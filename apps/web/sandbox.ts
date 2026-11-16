import { planSchema, type PlanRequest, type Step } from "@thevoice/core";
/** Deterministic examples for the public playground, explicitly labelled as a sandbox. */
export function sandboxPlan(request: PlanRequest) {
  const text = request.text.toLowerCase();
  const caps = request.snapshot.capabilities;
  const steps: Step[] = [];
  const add = (
    operation: Step["operation"],
    target: string,
    args: Record<string, unknown> = {},
    dependsOn: string[] = [],
  ) => {
    const id = `step-${steps.length + 1}`;
    steps.push({ id, operation, target, args, dependsOn });
    return id;
  };
  const find = (name: string) => caps.find((c) => c.id === name);
  const action = (
    name: string,
    args: Record<string, unknown>,
    dependencies: string[] = [],
  ) => {
    if (find(name)) return add("action", name, args, dependencies);
  };
  const route = (name: string) => {
    const cap = caps.find(
      (c) => c.kind === "route" && c.id === `route:${name}`,
    );
    if (cap) return add("navigate", cap.id);
  };
  let message = "";
  if (find("page:current") && /\b(scroll|go to the top)\b/.test(text)) {
    const direction = /top/.test(text)
      ? "top"
      : /bottom/.test(text)
        ? "bottom"
        : /up/.test(text)
          ? "up"
          : "down";
    add("scroll", "page:current", { direction });
    return planSchema.parse({ message: `Scroll ${direction}.`, steps });
  }
  if (find("page:current") && /^(find|search for)\s/.test(text)) {
    add("find", "page:current", {
      text: request.text.replace(/^(find|search for)\s+/i, "").trim(),
    });
    return planSchema.parse({
      message: "Find visible text on this page.",
      steps,
    });
  }
  if (
    /^(open|go to|show).*(docs|documentation)$/.test(text) &&
    find("route:docs")
  ) {
    add("navigate", "route:docs");
    return planSchema.parse({ message: "Open the documentation.", steps });
  }
  if (/\b(create|make|new)\b.*\bproject\b/.test(text)) {
    const name = request.text
      .match(
        /project(?:\s+(?:called|named))?\s+["']?([^,"']+?)(?:["']|,|\s+and\s|$)/i,
      )?.[1]
      ?.trim();
    if (!name)
      return {
        message: "What should the project be called?",
        clarification: "What should the project be called?",
        steps: [],
      };
    const project = action("create-project", { name });
    if (text.includes("invite"))
      action("invite-person", { name: "Sarah" }, project ? [project] : []);
    if (text.includes("task"))
      action(
        "create-task",
        { title: "Plan the launch" },
        project ? [project] : [],
      );
    message = `Create ${name}${text.includes("invite") ? ", invite Sarah" : ""}${text.includes("task") ? ", and add a task" : ""}.`;
  } else if (/invite/.test(text)) {
    const name = request.text.match(/invite\s+([a-z]+)/i)?.[1] ?? "Sarah";
    action("invite-person", { name });
    message = `Invite ${name}.`;
  } else if (/delete/.test(text)) {
    action("delete-project", {});
    message = "Delete the selected project.";
  } else if (/assign/.test(text)) {
    const name = request.text.match(/(?:to|assign)\s+(Sarah|Alex)/i)?.[1];
    if (!name)
      return {
        message: "Should I assign it to Sarah or Alex?",
        clarification: "Should I assign it to Sarah or Alex?",
        steps: [],
      };
    action("assign-task", { name });
    message = `Assign the first visible task to ${name}.`;
  } else if (/task/.test(text) && /add|create/.test(text)) {
    const title =
      request.text.match(
        /task(?:\s+(?:called|named))?\s+["']?(.+?)["']?$/i,
      )?.[1] ?? "New task";
    action("create-task", { title });
    message = `Add ${title}.`;
  } else if (/overdue|all tasks/.test(text)) {
    const dependency = route("tasks");
    action(
      "filter-tasks",
      { filter: text.includes("overdue") ? "overdue" : "all" },
      dependency ? [dependency] : [],
    );
    message = text.includes("overdue")
      ? "Show overdue tasks."
      : "Show all tasks.";
  } else if (
    /onboard|profile|form/.test(text) &&
    !/name|designer|team/.test(text)
  ) {
    route("onboarding");
    message = "Open onboarding.";
  } else if (/designer|team|my name|i.m |i am /.test(text)) {
    const name = request.text.match(/(?:i.m|i am|my name is)\s+([a-z]+)/i)?.[1];
    const size = request.text.match(
      /(?:team(?:\s+(?:of|has))?\s+)(\d+|five|three|ten)/i,
    )?.[1];
    const n = route("onboarding");
    if (name)
      action(
        "fill-profile",
        {
          name,
          role: text.includes("designer") ? "Designer" : "Developer",
          teamSize: size
            ? ({ five: "5", three: "3", ten: "10" }[size] ?? size)
            : "5",
        },
        n ? [n] : [],
      );
    message = "Fill your profile for review.";
  } else if (/project/.test(text)) {
    route("projects");
    message = "Open projects.";
  } else if (/home|dashboard|back/.test(text)) {
    route("tasks");
    message = "Open the dashboard.";
  } else if (
    /sarah|alex/.test(text) &&
    request.history.some((turn) => turn.content.includes("assign"))
  ) {
    const name = text.includes("sarah") ? "Sarah" : "Alex";
    action("assign-task", { name });
    message = `Assign the first visible task to ${name}.`;
  } else if (request.history.at(-1)?.content.includes("project be called")) {
    action("create-project", { name: request.text.trim() });
    message = `Create ${request.text.trim()}.`;
  } else
    return {
      message:
        "The no-key sandbox supports the suggested commands below. Configure Groq or local models for open-ended requests.",
      steps: [],
    };
  return planSchema.parse({ message, steps });
}
