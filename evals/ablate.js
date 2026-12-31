// Runs in the page. Takes one part of the agent away and leaves the rest alone, so what's lost is what that part was worth.
window.__ablate = (agent, part, config) => {
  const settings = {
    ...config,
    ...(part === "ranking" ? { budget: 1_000_000 } : {}),
    ...(part === "map" ? { map: { version: 1, screens: [], knowledge: [] } } : {}),
  };
  // The widget puts its own settings back every time it redraws. These have to win.
  const configure = agent.configure.bind(agent);
  agent.configure = patch => configure({ ...patch, ...settings });
  agent.configure({});
  const ask = agent.options.planner,
    cost = text => Math.ceil(text.length / 3.6) + 1,
    sent = (window.__sent = []);
  const question =
    /\?\s*$|^\s*(what|who|why|how|where|when|which|is|are|does|do|can|could|should|tell me|explain|describe|summari[sz]e)\b/i;
  // Same budget, same split, same layout. Only it takes whatever comes first on the page instead of what fits the request.
  const first = (text, goal) => {
    const shares = question.test(goal)
      ? { "TEXT ON SCREEN": 0.5, "SITE NOTES": 0.25, "CONTROLS ON SCREEN": 0.15, "OTHER SCREENS": 0.1 }
      : { "CONTROLS ON SCREEN": 0.62, "OTHER SCREENS": 0.14, "TEXT ON SCREEN": 0.12, "SITE NOTES": 0.04 };
    if (cost(text) <= 2200) return text; // It all fits, so there's nothing to choose.
    const blocks = text.split(/\n\n(?=[A-Z ]+\n)/).map(block => {
      const [title, ...lines] = block.split("\n");
      return { title, lines, kept: [] };
    });
    let left = 2200;
    const fill = (block, room) => {
      while (block.lines.length && cost(block.lines[0]) <= Math.min(room, left)) {
        const price = cost(block.lines[0]);
        room -= price;
        left -= price;
        block.kept.push(block.lines.shift());
      }
    };
    for (const block of blocks)
      if (!shares[block.title]) {
        block.kept = block.lines.splice(0);
        left -= cost(block.kept.join("\n"));
      }
    for (const block of blocks) if (shares[block.title]) fill(block, 2200 * shares[block.title]);
    // What one part didn't need goes to the others, as it does in the real one.
    for (const title of Object.keys(shares)) {
      const block = blocks.find(block => block.title === title);
      if (block) fill(block, Infinity);
    }
    return blocks
      .filter(block => block.kept.length)
      .map(block => [block.title, ...block.kept].join("\n"))
      .join("\n\n");
  };
  configure({
    planner: (request, signal) => {
      const changed = {
        ...request,
        ...(part === "ranking" ? { context: first(request.context, request.goal) } : {}),
        ...(part === "feedback"
          ? { steps: request.steps.map(step => step.replace(/: (worked|failed|unsure|declined)\. [\s\S]*$/, "")) }
          : {}),
      };
      sent.push({
        context: cost(changed.context),
        whole: cost(request.context),
        notes: /(^|\n)SITE NOTES\n/.test(changed.context),
        screens: /(^|\n)OTHER SCREENS\n/.test(changed.context),
        steps: changed.steps,
      });
      return ask(changed, signal);
    },
  });
};
