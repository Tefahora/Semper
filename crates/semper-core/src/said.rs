//! What an agent sends to be read, seen or heard, as SEMPER shows it.

use std::path::Path;

use agent_client_protocol::v1::schema::{
    Annotations, ContentBlock, EmbeddedResourceResource, ResourceLink, Role, ToolCallContent,
};

use base64::{Engine as _, prelude::BASE64_STANDARD};

use crate::session::Image;

/// Words in Markdown, and what is not words.
#[derive(Debug, Default, PartialEq)]
pub(crate) struct Said {
    pub text: String,
    pub images: Vec<Image>,
}

impl Said {
    fn words(text: String) -> Self {
        Self {
            text,
            ..Self::default()
        }
    }

    fn media(mime: String, data: String, name: Option<String>) -> Self {
        Self {
            images: vec![Image { mime, data, name }],
            ..Self::default()
        }
    }
}

/// An agent may mark what is for the model only.
fn is_for_user(annotations: Option<&Annotations>) -> bool {
    let audience = annotations.and_then(|annotations| annotations.audience.as_ref());
    audience.is_none_or(|roles| roles.is_empty() || roles.contains(&Role::User))
}

pub(crate) fn block(content: ContentBlock) -> Said {
    match content {
        ContentBlock::Text(text) if is_for_user(text.annotations.as_ref()) => {
            Said::words(text.text)
        }
        ContentBlock::Image(image) if is_for_user(image.annotations.as_ref()) => {
            match (image.data.is_empty(), image.uri) {
                (true, Some(uri)) => Said::words(link("image", &uri)),
                _ => Said::media(image.mime_type, image.data, None),
            }
        }
        ContentBlock::Audio(audio) if is_for_user(audio.annotations.as_ref()) => {
            Said::media(audio.mime_type, audio.data, None)
        }
        ContentBlock::ResourceLink(to) if is_for_user(to.annotations.as_ref()) => {
            Said::words(linked(&to))
        }
        ContentBlock::Resource(held) if is_for_user(held.annotations.as_ref()) => {
            match held.resource {
                EmbeddedResourceResource::TextResourceContents(file) => {
                    let name = link(file_name(&file.uri), &file.uri);
                    Said::words(format!("{name}\n\n{}", fenced(&file.text)))
                }
                EmbeddedResourceResource::BlobResourceContents(file) => {
                    let mime = file.mime_type.unwrap_or_default();
                    let shown = ["image/", "audio/", "application/pdf"];
                    if shown.iter().any(|kind| mime.starts_with(kind)) {
                        let name = file_name(&file.uri).to_string();
                        return Said::media(mime, file.blob, Some(name));
                    }
                    Said::words(link(file_name(&file.uri), &file.uri))
                }
                _ => Said::default(),
            }
        }
        _ => Said::default(),
    }
}

/// The account refuses larger requests, and Base64 adds a third.
const LARGEST_SOUND: u64 = 20_000_000;

/// The kind of a sound and what it holds, for an agent that hears. None: the file is something else.
pub(crate) fn sound(path: &Path) -> Option<(&'static str, String)> {
    let mime = crate::files::media_kind(path).filter(|mime| mime.starts_with("audio/"))?;
    let small = std::fs::metadata(path).ok()?.len() <= LARGEST_SOUND;
    let bytes = small.then(|| std::fs::read(path).ok())??;
    Some((mime, BASE64_STANDARD.encode(bytes)))
}

/// The words alone, where there is no place for the rest.
pub(crate) fn text(content: ContentBlock) -> Option<String> {
    let said = block(content);
    (!said.text.is_empty()).then_some(said.text)
}

pub(crate) fn output(content: &[ToolCallContent]) -> Said {
    let mut texts = Vec::new();
    let mut images = Vec::new();
    for item in content {
        if let ToolCallContent::Content(item) = item {
            let said = block(item.content.clone());
            if !said.text.is_empty() {
                texts.push(said.text);
            }
            images.extend(said.images);
        }
    }
    Said {
        text: texts.join("\n"),
        images,
    }
}

fn linked(to: &ResourceLink) -> String {
    let name = to.title.as_deref().unwrap_or(&to.name);
    let link = link(name, &to.uri);
    match to.description.as_deref().filter(|it| !it.is_empty()) {
        Some(description) => format!("{link}: {description}"),
        None => link,
    }
}

pub(crate) fn file_name(uri: &str) -> &str {
    let name = uri.trim_end_matches('/').rsplit(['/', '\\']).next();
    name.filter(|name| !name.is_empty()).unwrap_or(uri)
}

/// A file of this computer is written as a path: SEMPER opens it.
pub(crate) fn link(name: &str, uri: &str) -> String {
    let name = name.replace('[', "\\[").replace(']', "\\]");
    let to = uri.strip_prefix("file:///").unwrap_or(uri);
    let to = to.replace(' ', "%20").replace(['<', '>', '\n'], "");
    format!("[{name}](<{to}>)")
}

/// Whatever fences the text has itself.
fn fenced(text: &str) -> String {
    let mut fence = "```".to_string();
    while text.contains(&fence) {
        fence.push('`');
    }
    format!("{fence}\n{}\n{fence}", text.trim_end_matches('\n'))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn said(value: serde_json::Value) -> Said {
        block(serde_json::from_value(value).unwrap())
    }

    #[test]
    fn an_agent_that_hears_gets_sounds() {
        let folder = std::env::temp_dir().join("semper-sounds");
        std::fs::create_dir_all(&folder).unwrap();
        for name in ["a.WAV", "b.txt"] {
            std::fs::write(folder.join(name), "abc").unwrap();
        }
        let sound = |name| super::sound(&folder.join(name));
        assert_eq!(sound("a.WAV"), Some(("audio/wav", "YWJj".into())));
        assert_eq!(sound("b.txt"), None);
        assert_eq!(sound("none.mp3"), None);
    }

    #[test]
    fn all_that_is_sent_is_shown() {
        assert_eq!(said(json!({ "type": "text", "text": "hi" })).text, "hi");
        for (kind, mime) in [("image", "image/png"), ("audio", "audio/wav")] {
            let media = said(json!({ "type": kind, "data": "AAAA", "mimeType": mime }));
            assert_eq!((&*media.text, &*media.images[0].mime), ("", mime));
        }
        let far = json!({ "type": "resource_link", "name": "a [b]", "uri": "https://x.org/a b",
            "description": "why" });
        assert_eq!(said(far).text, "[a \\[b\\]](<https://x.org/a%20b>): why");
        let near = json!({ "type": "resource_link", "name": "a.md", "uri": "file:///C:/p/a.md" });
        assert_eq!(said(near).text, "[a.md](<C:/p/a.md>)");
        let file = json!({ "type": "resource",
            "resource": { "uri": "file:///C:/p/a.md", "text": "```\nx\n```\n" } });
        assert_eq!(
            said(file).text,
            "[a.md](<C:/p/a.md>)\n\n````\n```\nx\n```\n````"
        );
        let pdf = json!({ "type": "resource", "resource": { "uri": "file:///C:/p/a.pdf",
            "blob": "AAAA", "mimeType": "application/pdf" } });
        assert_eq!(said(pdf).images[0].name.as_deref(), Some("a.pdf"));
    }

    #[test]
    fn what_is_for_the_model_only_is_not_shown() {
        let only = |who: &str| json!({ "type": "text", "text": "hi", "annotations": { "audience": [who] } });
        assert_eq!(said(only("assistant")), Said::default());
        assert_eq!(said(only("user")).text, "hi");
    }
}
