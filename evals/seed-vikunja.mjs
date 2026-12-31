// Fills a fresh Vikunja with test data through its own API. Usage: node evals/seed-vikunja.mjs [http://localhost:3456]
const api = `${process.argv[2] ?? "http://localhost:3456"}/api/v1`;
let token = "";
const call = async (method, path, body) => {
  const response = await fetch(api + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body && JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(`${method} ${path}: ${result.message}`);
  return result;
};
const sam = { username: "sam", password: "local-password-1" };
await call("POST", "/register", { ...sam, email: "sam@example.test" }).catch(() => {}); // Already there is fine.
token = (await call("POST", "/login", sam)).token;
if ((await call("GET", "/projects")).some(item => item.title === "Website relaunch"))
  throw new Error("It's seeded already. Delete the database to start over.");

const labels = {};
for (const [title, hex_color] of [
  ["Bug", "d64545"],
  ["Waiting", "8a6d1d"],
])
  labels[title] = await call("PUT", "/labels", { title, hex_color });
const project = async (title, description, tasks) => {
  const { id } = await call("PUT", "/projects", { title, description });
  for (const { label, done, ...task } of tasks) {
    const made = await call("PUT", `/projects/${id}/tasks`, task);
    if (label) await call("PUT", `/tasks/${made.id}/labels`, { label_id: labels[label].id });
    if (done) await call("POST", `/tasks/${made.id}`, { ...made, done: true });
  }
};
await project("Website relaunch", "New site before spring", [
  { title: "Write the About page" },
  { title: "Fix the broken contact form", label: "Bug", priority: 4 },
  { title: "Email Daniel about the logo", label: "Waiting" },
  { title: "Buy the new domain", done: true },
]);
await project("Kitchen renovation", "Budget is 4000", [
  { title: "Order the tiles", due_date: "2027-03-14T12:00:00+05:30" },
  { title: "Call the electrician" },
  { title: "Paint the cabinets" },
]);
await project("Book club", "First Thursday of the month", [
  { title: "Choose the next book" },
  { title: "Email Daniel about the venue" },
]);
await call("PUT", "/teams", { name: "Family" });
console.log((await call("GET", "/projects")).length, "projects,", (await call("GET", "/tasks")).length, "tasks");
