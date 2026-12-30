//! What is inside a block of the page of a project: its own diagram, only told
//! when the user asks for it. A layer only speaks of its block, of which SEMPER
//! knows the files, and of the blocks around it, which it cannot change.

use std::collections::BTreeSet;

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{
    diagram::{self, Block, Diagram, DiagramView, Lane, LaneKind},
    places::Places,
    project::{
        Explanation, Link, Page, Part, TOLD, against_code, files_in, inside, now, told_links,
    },
};

/// With fewer lines of code, reading them is quicker than another diagram.
const DEEP: usize = 200;

/// The diagram of a block.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Detail {
    /// The ids of the blocks to go through, from the page to this one.
    pub path: Vec<String>,
    pub agent: String,
    /// Milliseconds since 1970.
    pub at: u64,
    pub diagram: Diagram,
}

/// A block seen from the inside.
#[derive(Debug, Serialize)]
pub struct Layer {
    /// The blocks to go through, this one last.
    pub trail: Vec<Step>,
    /// Its files, each as a part.
    pub parts: Vec<Part>,
    /// Which file needs which other.
    pub links: Vec<Link>,
    /// Nothing until the user asks for it.
    pub detail: Option<DetailView>,
    /// Its blocks that can be entered.
    pub deep: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct Step {
    pub id: String,
    pub title: String,
    pub text: String,
}

#[derive(Debug, Serialize)]
pub struct DetailView {
    pub agent: String,
    pub at: u64,
    #[serde(flatten)]
    pub view: DiagramView,
}

/// The blocks that have enough code to be entered. Inside a block, one that
/// stands for all of it would say the same again.
pub(crate) fn deep(diagram: &Diagram, parts: &[Part], inside: bool) -> Vec<String> {
    let blocks = diagram.blocks.iter().filter(|block| {
        let mine = || parts.iter().filter(|part| block.parts.contains(&part.path));
        mine().map(|part| part.lines).sum::<usize>() >= DEEP
            && !(inside && mine().count() == parts.len())
    });
    blocks.map(|block| block.id.clone()).collect()
}

impl Explanation {
    /// The diagram that shows the blocks of a layer. The page itself has no path.
    fn shown(&self, path: &[String]) -> Option<&Diagram> {
        if path.is_empty() {
            return Some(&self.diagram);
        }
        let mut details = self.details.iter();
        details
            .find(|detail| detail.path == path)
            .map(|detail| &detail.diagram)
    }

    fn block(&self, path: &[String]) -> Option<&Block> {
        let (id, above) = path.split_last()?;
        let mut blocks = self.shown(above)?.blocks.iter();
        blocks.find(|block| block.id == *id && !block.around)
    }

    /// The path of a block, as an agent writes it.
    fn path(&self, written: &str) -> Result<Vec<String>> {
        let layers = std::iter::once((&[][..], &self.diagram)).chain(
            self.details
                .iter()
                .map(|detail| (&*detail.path, &detail.diagram)),
        );
        for (above, diagram) in layers {
            for block in diagram.blocks.iter().filter(|block| !block.around) {
                let path = [above, std::slice::from_ref(&block.id)].concat();
                if path.join("/") == written.trim() {
                    return Ok(path);
                }
            }
        }
        bail!("no block \"{written}\" on the page of the project")
    }

    /// A block names parts of the project on the page, and files further in.
    fn files(&self, path: &[String], places: &Places) -> Result<Vec<String>> {
        let block = self.block(path).context("this block is gone")?;
        Ok(match path.len() {
            1 => files_in(places, &block.parts),
            _ => block.parts.clone(),
        })
    }

    /// What a layer shows. Reads files.
    pub(crate) fn layer(&self, path: &[String], places: &Places) -> Result<Layer> {
        let trail = (1..=path.len()).map(|end| {
            let block = self.block(&path[..end]).context("this block is gone")?;
            Ok(Step {
                id: block.id.clone(),
                title: block.title.clone(),
                text: block.text.clone(),
            })
        });
        let trail = trail.collect::<Result<_>>()?;
        let project = inside(places, &self.files(path, places)?);
        let detail = self.details.iter().find(|detail| detail.path == path);
        Ok(Layer {
            trail,
            deep: detail.map_or_else(Vec::new, |detail| {
                deep(&detail.diagram, &project.parts, true)
            }),
            detail: detail.map(|detail| DetailView {
                agent: detail.agent.clone(),
                at: detail.at,
                view: DiagramView::new(detail.diagram.clone(), places),
            }),
            parts: project.parts,
            links: project.links,
        })
    }

    /// The blocks linked to one, as they stand around its diagram.
    fn around(&self, path: &[String]) -> Around {
        let mut around = Around::default();
        let Some((id, diagram)) = path
            .split_last()
            .and_then(|(id, above)| Some((id, self.shown(above)?)))
        else {
            return around;
        };
        let Some(own) = diagram.blocks.iter().find(|block| block.id == *id) else {
            return around;
        };
        for (index, lane) in diagram.lanes.iter().enumerate() {
            for block in diagram.blocks.iter().filter(|block| block.lane == index) {
                let linked = |from: &str, to: &str| {
                    let mut links = diagram.links.iter();
                    links.any(|link| link.from == from && link.to == to)
                };
                let (uses, used) = (linked(&block.id, id), linked(id, &block.id));
                if !uses && !used {
                    continue;
                }
                around.blocks.push(Neighbour {
                    // What comes before stays above, as on the diagram of the user.
                    above: index < own.lane || (index == own.lane && uses),
                    uses,
                    lane: lane.clone(),
                    block: block.clone(),
                });
            }
        }
        around
    }
}

#[derive(Default)]
struct Around {
    blocks: Vec<Neighbour>,
}

struct Neighbour {
    above: bool,
    /// It uses the block, or is only used by it.
    uses: bool,
    lane: Lane,
    block: Block,
}

impl Around {
    /// Adds those that the diagram links to, in lanes of their own.
    fn put(self, diagram: &mut Diagram) {
        let linked = |id: &String| {
            let mut links = diagram.links.iter();
            links.any(|link| link.from == *id || link.to == *id)
        };
        let (above, below): (Vec<_>, Vec<_>) = self
            .blocks
            .into_iter()
            .filter(|neighbour| linked(&neighbour.block.id))
            .partition(|neighbour| neighbour.above);
        let mut lanes: Vec<Lane> = Vec::new();
        let place = |lanes: &mut Vec<Lane>, first: usize, neighbour: Neighbour| {
            let known = lanes[first..]
                .iter()
                .position(|lane| *lane == neighbour.lane);
            let lane = known.map_or(lanes.len(), |index| first + index);
            if known.is_none() {
                lanes.push(neighbour.lane);
            }
            Block {
                lane,
                sources: Vec::new(),
                parts: Vec::new(),
                around: true,
                ..neighbour.block
            }
        };
        let mut blocks: Vec<_> = above
            .into_iter()
            .map(|neighbour| place(&mut lanes, 0, neighbour))
            .collect();
        let first = lanes.len();
        lanes.append(&mut diagram.lanes);
        blocks.extend(diagram.blocks.drain(..).map(|block| Block {
            lane: block.lane + first,
            ..block
        }));
        let own = lanes.len();
        blocks.extend(
            below
                .into_iter()
                .map(|neighbour| place(&mut lanes, own, neighbour)),
        );
        (diagram.lanes, diagram.blocks) = (lanes, blocks);
    }
}

#[derive(Deserialize)]
struct Told {
    block: String,
    diagram: Value,
}

const NOT_YET: &str = "this project has no page yet: use project_explain first";

impl Page {
    fn explanation(&self) -> Result<Explanation> {
        let store = self
            .store
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        self.read(&store)?.context(NOT_YET)
    }

    /// What an agent needs to know to draw the inside of a block.
    pub(crate) fn inside(&self, block: &str) -> Result<String> {
        let page = self.explanation()?;
        let path = page.path(block)?;
        let mut project = inside(&self.places, &page.files(&path, &self.places)?);
        let block = page.block(&path).context("this block is gone")?;
        let mut lines = vec![
            format!("{}: {}", block.title, block.text),
            "Its files:".into(),
        ];
        project
            .parts
            .sort_by_key(|part| std::cmp::Reverse(part.lines));
        let files = project.parts.iter().take(TOLD);
        lines.extend(files.map(|file| format!("- {}: {} lines of code", file.path, file.lines)));
        if let Some(more) = project.parts.len().checked_sub(TOLD + 1) {
            lines.push(format!("and {} smaller ones", more + 1));
        }
        lines.extend(told_links(&project.links));
        let around = page.around(&path).blocks;
        if !around.is_empty() {
            lines.push("The blocks around it, to link by their id:".into());
        }
        lines.extend(around.iter().map(|Neighbour { block, uses, .. }| {
            let how = if *uses { "uses it" } else { "is used by it" };
            format!("- {}: {}, {how}. {}", block.id, block.title, block.text)
        }));
        Ok(lines.join("\n"))
    }

    pub(crate) fn detail(&self, arguments: Value) -> Result<String> {
        let told: Told = serde_json::from_value(arguments).context("Not kept")?;
        let page = self.explanation()?;
        let path = page.path(&told.block)?;
        let files = page.files(&path, &self.places)?;
        let around = page.around(&path);
        let known: Vec<_> = around
            .blocks
            .iter()
            .map(|Neighbour { block, lane, .. }| (&*block.id, lane.kind == LaneKind::Person))
            .collect();
        let again = "Nothing was kept. Correct this and send everything again:";
        let mut diagram = diagram::read(&self.places, diagram::coded(told.diagram), &known)
            .with_context(|| again.to_string())?;
        diagram.calm();
        let mut problems = against_code(&diagram, &inside(&self.places, &files), &self.places);
        let files: BTreeSet<_> = files.iter().collect();
        for block in &diagram.blocks {
            for source in block.sources.iter().filter(|s| !files.contains(&s.path)) {
                let (id, path) = (&block.id, &source.path);
                problems.push(format!("{id}: {path} is not a file of this block"));
            }
        }
        let outside = |id: &String| known.iter().any(|(around, _)| around == id);
        let mut links = diagram.links.iter();
        if !known.is_empty() && !links.any(|link| outside(&link.from) || outside(&link.to)) {
            problems.push("no link with the blocks around: how is it used?".into());
        }
        if !problems.is_empty() {
            bail!("{again}\n{}", problems.join("\n"));
        }
        around.put(&mut diagram);

        let store = self
            .store
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        // Another agent may have added a detail, or told the whole page again.
        let mut page = self.read(&store)?.context(NOT_YET)?;
        page.block(&path).context("this block is gone")?;
        // What was further in was about blocks that are no longer there.
        page.details
            .retain(|detail| !detail.path.starts_with(&path));
        page.details.push(Detail {
            path,
            agent: self.agent.clone(),
            at: now(),
            diagram,
        });
        self.write(&store, page)?;
        Ok(
            "The user sees it now on the page of the project. Say so in one sentence, without \
            repeating it."
                .into(),
        )
    }
}
