// Fills a local copy of Unified with test data. Usage: node seed-unified.mjs <path to unified/backend>
import { createRequire } from "node:module";
import path from "node:path";
const backend = path.resolve(process.argv[2]);
const require = createRequire(path.join(backend, "server.js"));
const mongoose = require("mongoose");
await mongoose.connect(process.env.MONGO_URI ?? "mongodb://127.0.0.1:57017/unified?replicaSet=rs0");
const [User, Project, Feedback] = ["User", "Project", "Feedback"].map(name => require(`./models/${name}`));
const user = await User.findOne({ email: "sam@example.test" });
if (!user) throw new Error("Sign in once first, so the account exists.");
await Project.deleteMany({ userId: user._id });
await Feedback.deleteMany({});
for (const name of ["saved_projects", "saved_feedbacks"]) await mongoose.connection.db.collection(name).deleteMany({});
const field = (type, label, required = false, options = []) => ({
  type,
  label,
  required,
  options: options.map(value => ({ label: value, value })),
});
const make = async (name, description, fields, answers, issues = []) => {
  const project = await Project.create({
    name,
    description,
    userId: user._id,
    fields,
    workbenchIssues: issues.map((issue, position) => ({ position, ...issue })),
  });
  for (const answer of answers) await Feedback.create({ projectId: project._id, formAnswers: answer });
  return project;
};
await make(
  "Checkout survey",
  "Why people leave at payment",
  [field("textarea", "What stopped you?", true), field("email", "Email")],
  [
    { "What stopped you?": "The card form kept rejecting my postcode", Email: "ana@example.test" },
    { "What stopped you?": "Shipping cost only showed at the end", Email: "tom@example.test" },
    { "What stopped you?": "I wanted to pay with PayPal" },
  ],
  [
    { title: "Postcode rejected on card form", description: "Reported by Ana", status: "todo" },
    { title: "Show shipping cost earlier", status: "in_progress" },
  ],
);
await make(
  "Mobile app feedback",
  "Notes from the beta group",
  [field("textarea", "What should we fix first?", true), field("mcq", "Which phone?", false, ["iPhone", "Android"])],
  [
    { "What should we fix first?": "The app logs me out every day", "Which phone?": "Android" },
    { "What should we fix first?": "Dark mode is hard to read", "Which phone?": "iPhone" },
  ],
);
await make(
  "Beta waitlist",
  "People who want early access",
  [field("text", "Name", true), field("email", "Email", true)],
  [],
);
console.log(await Project.countDocuments(), "projects,", await Feedback.countDocuments(), "answers");
await mongoose.disconnect();
