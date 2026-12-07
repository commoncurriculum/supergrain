import type { Route } from "./+types/home";

import { useState } from "react";
import { Link } from "react-router";

import { CornField } from "@/components/corn/corn-field";
import { gitConfig } from "@/lib/shared";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Supergrain: reactive objects for React" },
    {
      name: "description",
      content:
        "Reactive objects for React. Change one property and only the code that read it runs again.",
    },
  ];
}

const github = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;
const install = "npm i @supergrain/kernel";

function Install() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="sg-corn-install"
      onClick={() => {
        void navigator.clipboard?.writeText(install).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? "Copied" : install}
    </button>
  );
}

export default function Home() {
  return (
    <main className="sg-corn">
      <h1 className="sr-only">Supergrain</h1>
      <CornField />
      <nav className="sg-corn-nav">
        <Link to="/docs">Docs</Link>
        <a href={github}>GitHub</a>
        <Install />
      </nav>
    </main>
  );
}
