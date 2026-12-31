import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { BounceSidebar } from "@/components/motion/bounce-sidebar";

export interface Section {
  id: string;
  label: string;
}
/** What's on the docs page. The dot sits next to the part you're reading. */
export function Contents({ sections }: { sections: Section[] }) {
  const [now, setNow] = useState(sections[0].id),
    [open, setOpen] = useState(false);
  useEffect(() => {
    const heads = sections.map(section => document.getElementById(section.id)!);
    let frame = 0;
    const mark = () => {
      frame = 0;
      // The last part is short, so its heading never makes it to the top.
      const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
      setNow(
        (end ? heads.at(-1)! : (heads.filter(head => head.getBoundingClientRect().top < 160).at(-1) ?? heads[0])).id,
      );
    };
    const soon = () => {
      frame ||= requestAnimationFrame(mark);
    };
    addEventListener("scroll", soon, { passive: true });
    mark();
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", soon);
    };
  }, [sections]);
  return (
    <div className="contents" data-open={open}>
      <button
        type="button"
        className="contents-button"
        aria-expanded={open}
        aria-controls="on-this-page"
        onClick={() => setOpen(!open)}
      >
        On this page
        <HugeiconsIcon icon={ArrowDown01Icon} size={20} />
      </button>
      <div id="on-this-page" className="contents-list">
        <BounceSidebar
          ariaLabel="On this page"
          value={now}
          onValueChange={() => setOpen(false)}
          items={sections.map(section => ({ ...section, href: `#${section.id}` }))}
          itemClassName="contents-item"
          indicatorClassName="contents-dot"
        />
      </div>
    </div>
  );
}
