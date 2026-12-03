import { render } from "preact";
import { App } from "@/popup/App";
import "@/popup/popup.css";

const root = document.getElementById("app");
if (root === null) throw new Error("Missing #app element");
render(<App />, root);
