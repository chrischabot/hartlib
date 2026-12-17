// Wakes up the page the Worker rendered: the same App, given the same data, takes over the existing HTML.
import { hydrateRoot } from "react-dom/client";
import { setRender } from "./api";
import { App } from "./app";
import type { Boot } from "./types";

const boot = JSON.parse(document.getElementById("boot")!.textContent!) as Boot;
setRender(boot.render);
hydrateRoot(document.getElementById("root")!, <App boot={boot} />);
