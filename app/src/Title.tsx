import { t } from "./strings";

/** Click to rename. An empty title changes nothing. */
export function Title(props: {
  title: string;
  editing: boolean;
  onEdit: (editing: boolean) => void;
  onRename: (title: string) => void;
}) {
  const { title, editing, onEdit, onRename } = props;
  if (!editing) {
    return (
      <h1>
        <button className="quiet" title={t.rename} onClick={() => onEdit(true)}>
          {title || t.newConversation}
        </button>
      </h1>
    );
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        event.currentTarget.querySelector("input")?.blur();
      }}
    >
      <input
        autoFocus
        defaultValue={title}
        aria-label={t.rename}
        onFocus={(event) => event.target.select()}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.currentTarget.value = title;
          event.currentTarget.blur();
        }}
        onBlur={(event) => {
          const value = event.target.value.trim();
          onEdit(false);
          if (value && value !== title) onRename(value);
        }}
      />
    </form>
  );
}
