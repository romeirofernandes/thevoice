import { useState, type FormEvent } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { useSound } from "@/lib/sound";
import { deleteSound } from "@/lib/sounds/delete";
import { popSound } from "@/lib/sounds/pop";
import { toggleOffSound, toggleOnSound } from "@/lib/sounds/toggle";
import { Delete02Icon, PlusSignIcon, Tick02Icon } from "@hugeicons/core-free-icons";

interface Chore { id: number; name: string; done: boolean }
const first: Chore[] = [{ id: 1, name: "Nap in the sun", done: false }, { id: 2, name: "Bath", done: false }, { id: 3, name: "Judge the neighbours", done: true }, { id: 4, name: "Push the glass off the table", done: false }];
const views = ["All", "To do", "Done"] as const;

/** An ordinary little app. It knows nothing about the assistant. */
export function Chores() {
  const [chores, setChores] = useState(first);
  const [view, setView] = useState<(typeof views)[number]>("All");
  const [name, setName] = useState("");
  const added = useSound(popSound), removed = useSound(deleteSound), ticked = useSound(toggleOnSound), unticked = useSound(toggleOffSound);
  const shown = chores.filter(chore => view === "All" || chore.done === (view === "Done"));
  const add = (event: FormEvent) => {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    setChores([...chores, { id: Math.max(0, ...chores.map(chore => chore.id)) + 1, name: clean, done: false }]);
    added(); setName(""); if (view === "Done") setView("All");
  };
  return <section className="chores" aria-labelledby="chores-title">
    <header>
      <h3 id="chores-title">The cat's list</h3>
      <p>{chores.filter(chore => !chore.done).length} to do</p>
    </header>
    <Tabs value={view} onValueChange={setView} sound className="views"><TabsList className="tab-list" aria-label="Show">{views.map(item => <TabsTrigger key={item} value={item} className="tab" indicatorClassName="tab-pill" labelClassName="tab-on">{item}</TabsTrigger>)}</TabsList></Tabs>
    <ul>
      {shown.map(chore => <li key={chore.id} data-done={chore.done}>
        <label><input type="checkbox" checked={chore.done} onChange={() => { (chore.done ? unticked : ticked)(); setChores(chores.map(item => item.id === chore.id ? { ...item, done: !item.done } : item)); }} /><span className="box" aria-hidden="true"><HugeiconsIcon icon={Tick02Icon} size={16} strokeWidth={2.4} /></span><span>{chore.name}</span></label>
        <button type="button" aria-label={`Remove ${chore.name}`} onClick={() => { removed(); setChores(chores.filter(item => item.id !== chore.id)); }}><HugeiconsIcon icon={Delete02Icon} size={18} /></button>
      </li>)}
      {!shown.length && <li className="none">Nothing here. Back to sleep.</li>}
    </ul>
    <form onSubmit={add}><label htmlFor="new-chore" className="quiet">New item</label><input id="new-chore" value={name} onChange={event => setName(event.target.value)} placeholder="New item" maxLength={60} autoComplete="off" /><button type="submit" aria-label="Add item"><HugeiconsIcon icon={PlusSignIcon} size={18} /></button></form>
  </section>;
}
