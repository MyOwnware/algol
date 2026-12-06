import { render } from "preact";
import { App } from "@/welcome/App";
import "@/options/options.css";
import "@/welcome/welcome.css";

const root = document.getElementById("app");
if (root === null) throw new Error("Missing #app element");
render(<App />, root);
