import { render } from "preact";
import { App } from "@/options/App";
import "@/options/options.css";

const root = document.getElementById("app");
if (root === null) throw new Error("Missing #app element");
render(<App />, root);
