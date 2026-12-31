import { Fragment } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { Command } from "./App.js";

interface Setup {
  id: string;
  name: string;
  note: string;
  files: [string, string][];
}
const key: [string, string] = [".env.local", "Your key. It never leaves your server."],
  notes: [string, string] = ["voice.notes.md", "You write what your site is, in plain words."],
  map: [string, string] = ["voice.map.json", "Your screens and buttons, listed on your machine."];
const vite: [string, string][] = [["vite.config.ts", "One line. Adds the button and a local API."], notes, map, key];
const setups: Setup[] = [
  { id: "react", name: "React", note: "on Vite", files: vite },
  {
    id: "next",
    name: "Next.js",
    note: "App Router",
    files: [
      ["app/layout.tsx", "One line, before the body closes."],
      ["app/voice-layer.tsx", "The button."],
      ["app/api/voice/[step]/route.ts", "Talks to the AI, so your key stays hidden."],
      notes,
      map,
      key,
    ],
  },
  { id: "vue", name: "Vue", note: "on Vite", files: vite },
  { id: "svelte", name: "Svelte", note: "on Vite", files: vite },
  {
    id: "sveltekit",
    name: "SvelteKit",
    note: "with Vite",
    files: [
      ["src/hooks.client.ts", "The button."],
      ["vite.config.ts", "One line, for the local API."],
      ["src/routes/api/voice/[step]/+server.ts", "Talks to the AI, so your key stays hidden."],
      notes,
      map,
      key,
    ],
  },
  {
    id: "nuxt",
    name: "Nuxt",
    note: "version 4",
    files: [
      ["app/plugins/voice.client.ts", "The button."],
      ["server/api/voice/[step].post.ts", "Talks to the AI, so your key stays hidden."],
      notes,
      map,
      [".env", "Your key. It never leaves your server."],
    ],
  },
  {
    id: "other",
    name: "Others",
    note: "by hand",
    files: [
      ["your page", "Call mountVoice() once, in the browser."],
      ["your server", "One POST route, with one line in it."],
      notes,
      map,
    ],
  },
];
/** Where to run it, and what your project looks like afterwards. Everything new has a flower on it. */
export function Plant() {
  return (
    <section className="plant" aria-labelledby="plant-title">
      <div className="words">
        <h2 id="plant-title">Plant it in your frontend</h2>
        <p>
          Run the command in the folder your website lives in, next to its <code>package.json</code>. Not the backend.
          If your repo holds a few projects, run it from the top and it finds the right one.
        </p>
        <p>It shows you every file first, and touches nothing until you say yes.</p>
        <Command />
      </div>
      <div className="project" data-usethevoice="">
        <Tabs defaultValue="react" sound className="card">
          <TabsList className="tab-list" wrapperClassName="tab-row" aria-label="Your framework">
            {setups.map(item => (
              <TabsTrigger
                key={item.id}
                value={item.id}
                className="tab"
                indicatorClassName="tab-pill"
                labelClassName="tab-on"
              >
                {item.name}
              </TabsTrigger>
            ))}
          </TabsList>
          {setups.map(setup => (
            <TabsContent key={setup.id} value={setup.id} className="setup">
              <h3 className="quiet">
                What it adds to a {setup.name} project, {setup.note}
              </h3>
              <ul className="tree">
                <li className="old">my-project</li>
                <li className="old in">backend</li>
                <li className="here in">
                  web <strong>run it here</strong>
                </li>
                <li className="old in-2">package.json</li>
                {setup.files.map(([file, what], i) => (
                  <li className="new in-2" key={file} style={{ "--late": `${i * 45}ms` } as React.CSSProperties}>
                    <Sprout />
                    <div>
                      <code>
                        {file.split("/").map((part, j, all) => (
                          <Fragment key={j}>
                            {part}
                            {j < all.length - 1 && (
                              <>
                                /<wbr />
                              </>
                            )}
                          </Fragment>
                        ))}
                      </code>
                      <p>{what}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </section>
  );
}
/** The hero's daisy, with the hero's yellow. */
const Sprout = () => (
  <svg className="sprout" viewBox="0 0 28 44" width="28" height="44" aria-hidden="true">
    <path d="M13 44Q12 30 15 15" fill="none" stroke="#537f24" strokeWidth="2.2" strokeLinecap="round" />
    {[0, 1, 2, 3, 4].map(i => (
      <ellipse
        key={i}
        cx="7"
        rx="6.2"
        ry="3.9"
        fill="#fff"
        transform={`translate(15 13) scale(1 .82) rotate(${i * 72 + 18})`}
      />
    ))}
    <ellipse cx="15" cy="13" rx="4.4" ry="3.6" fill="#edb82f" />
  </svg>
);
