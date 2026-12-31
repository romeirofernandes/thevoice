import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./App.js";
import { Contents, type Section } from "./Contents.js";
import { DocsEnd, DocsMeadow } from "./Painted.js";
export const page = () =>
  renderToString(
    <StrictMode>
      <App />
    </StrictMode>,
  );
export const scene = () =>
  renderToString(
    <StrictMode>
      <DocsMeadow />
    </StrictMode>,
  );
export const end = () =>
  renderToString(
    <StrictMode>
      <DocsEnd />
    </StrictMode>,
  );
export const side = (sections: Section[]) =>
  renderToString(
    <StrictMode>
      <Contents sections={sections} />
    </StrictMode>,
  );
