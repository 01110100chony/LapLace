import { createRoot } from "react-dom/client";
import { App } from "./App";
import { activeLocale } from "./locale/index.ts";
import "./theme.css";
import "./styles.css";
import "./work.css";
import "./living-system.css";
import "./preview/preview.css";
import "./preview/instruments.css";
import "./shell.css";
import "./graph/graph.css";
import "./studio.css";
import "./workbench.css";
import "./product.css";

document.documentElement.lang = activeLocale;
createRoot(document.getElementById("root")!).render(<App />);
import "./flow.css";
