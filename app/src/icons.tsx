import {
  Archive as LucideArchive,
  ArchiveRestore,
  AppWindow,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Bot,
  Box,
  Brain,
  Check,
  ChevronRight,
  Clock,
  Columns2,
  Copy as LucideCopy,
  CornerDownRight,
  Ellipsis,
  Eye,
  FileDiff,
  FileText,
  Folder as LucideFolder,
  FolderGit2,
  FolderOpen,
  FolderPlus,
  Gauge as LucideGauge,
  GitBranch,
  Globe,
  House,
  Info,
  Lightbulb,
  Megaphone,
  OctagonAlert,
  TriangleAlert,
  Keyboard as LucideKeyboard,
  Image as LucideImage,
  LibraryBig,
  Map as MapIcon,
  Play,
  Server as LucideServer,
  Square,
  type LucideIcon,
  Maximize2,
  MessageCircle,
  Mic,
  MessageCircleQuestionMark,
  MessagesCircle,
  Minimize2,
  Palette as LucidePalette,
  Paperclip,
  Pencil as LucidePencil,
  Pin as LucidePin,
  Plug,
  Plus as LucidePlus,
  RotateCcw,
  RotateCw,
  Search as LucideSearch,
  Shield,
  ShieldQuestionMark,
  ListFilter,
  ListTree,
  SlidersHorizontal,
  SquareArrowOutUpRight,
  SquareMousePointer,
  Smartphone,
  Tablet,
  Monitor,
  Fullscreen,
  Download,
  Tag as LucideTag,
  Trash2,
  Undo2,
  UnfoldVertical,
  X,
} from "lucide-react";
import type { Movable } from "./layout";
import type { Command } from "./shortcuts";
import * as Solid from "./solid";

/** One look for all the icons: `style.css` gives the size. */
const icon = (Shape: LucideIcon, className = "icon") =>
  function Icon() {
    return <Shape className={className} strokeWidth={1.75} aria-hidden="true" />;
  };

export const Plus = icon(LucidePlus);
export const Arrow = icon(ArrowUp);
/** To the end of the conversation. */
export const Down = icon(ArrowDown);
/** An agent whose logo is not known. */
export const Unknown = icon(Bot, "icon maker");
export const Dots = icon(Ellipsis);
export const Chevron = icon(ChevronRight, "chevron");
/** The lines between two changes. */
export const Unfold = icon(UnfoldVertical);
export const Clip = icon(Paperclip);
export const Close = icon(X);
export const Later = icon(Clock);
export const Microphone = icon(Mic);
export const Folder = icon(LucideFolder);
export const NewFolder = icon(FolderPlus);
export const Twin = icon(FolderGit2);
export const Line = icon(GitBranch);
/** A project. A folder is only a folder. */
export const Project = icon(Box);
/** What a project is and how it is made. */
export const Understand = icon(MapIcon);
export const Online = icon(Globe);
export const Sliders = icon(SlidersHorizontal);
/** How a list is arranged. */
export const Arrange = icon(ListFilter);
export const Talk = icon(MessageCircle);
/** A conversation opened from another one. */
export const Child = icon(CornerDownRight, "icon maker");
/** Beside a conversation. */
export const Apart = icon(MessagesCircle, "icon maker");
/** The agent asks. */
export const Ask = icon(MessageCircleQuestionMark, "icon maker");
export const Larger = icon(Maximize2);
export const Smaller = icon(Minimize2);
export const Search = icon(LucideSearch);
export const Go = icon(ArrowRight);
export const Reset = icon(RotateCcw);
export const Library = icon(LibraryBig);
export const Beside = icon(Columns2);
export const Back = icon(ArrowLeft);
/** To an earlier moment, not to the page before. */
export const Rewind = icon(Undo2);
/** Shows the agent a part of what it made. */
export const Point = icon(SquareMousePointer);
/** The widths of a page. */
export const Phone = icon(Smartphone);
export const Slate = icon(Tablet);
export const Screen = icon(Monitor);
export const Full = icon(Fullscreen);
export const Export = icon(Download);
export const Reload = icon(RotateCw);
/** What runs on this computer to show a page. */
export const Server = icon(LucideServer);
export const Start = icon(Play);
/** Full: empty, it would be a box to tick. */
export const Halt = () => <Square className="icon halt" strokeWidth={1.75} fill="currentColor" aria-hidden="true" />;
export const Permit = icon(ShieldQuestionMark);
export const Changed = icon(FileDiff);
export const kindIcon = {
  page: icon(AppWindow),
  text: icon(FileText),
  image: icon(LucideImage),
};
/** What an agent sets apart in its answer. */
export const noteIcon = {
  note: icon(Info),
  tip: icon(Lightbulb),
  important: icon(Megaphone),
  warning: icon(TriangleAlert),
  caution: icon(OctagonAlert),
};
export const Pencil = icon(LucidePencil);
export const Pin = icon(LucidePin);
export const Tag = icon(LucideTag);
export const Copy = icon(LucideCopy);
export const Archive = icon(LucideArchive);
export const Gauge = icon(LucideGauge);
export const Unarchive = icon(ArchiveRestore);
export const Home = icon(House);
export const Trash = icon(Trash2);
export const Reveal = icon(FolderOpen);
export const Reviewed = icon(Check);
export const Look = icon(Eye);
export const Tree = icon(ListTree);
export const Outside = icon(SquareArrowOutUpRight);
export const pageIcon = {
  general: Sliders,
  appearance: icon(LucidePalette),
  keys: icon(LucideKeyboard),
  memory: icon(Brain),
  skills: icon(BookOpen),
  tools: icon(Plug),
  agents: icon(Bot),
  security: icon(Shield),
};
export const panelIcon: Record<Movable, () => React.ReactNode> = {
  conversations: Solid.Conversations,
  project: Solid.Understand,
  files: Solid.Files,
  changes: Solid.Changes,
  preview: Solid.Preview,
  artifacts: Solid.Artifacts,
  diagram: Solid.Diagram,
  aside: Solid.Aside,
  terminal: Solid.Terminal,
  beside: Solid.Talk,
};
/** In the search, for the commands that have one elsewhere: the others show an arrow. */
export const commandIcon: Partial<Record<Command, () => React.ReactNode>> = {
  new: Plus,
  next: Go,
  previous: Back,
  leave: Close,
  find: Search,
  dictate: Microphone,
  settings: Sliders,
  help: pageIcon.keys,
};
