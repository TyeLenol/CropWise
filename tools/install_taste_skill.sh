#!/usr/bin/env bash
# Install the official Taste Skill for a local coding agent when desired.
# This is optional. CropWise itself does not depend on this skill.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
if ! command -v node >/dev/null 2>&1 || ! command -v npx >/dev/null 2>&1; then
  echo "Node.js and npm/npx are needed. CropWise itself can run without Taste Skill." >&2
  exit 1
fi
NODE_MAJOR="$(node -p "parseInt(process.versions.node.split('.')[0], 10)")"
if (( NODE_MAJOR < 22 )); then
  echo "Taste Skill requires Node.js 22 or newer; found $(node --version)." >&2
  exit 1
fi
printf '%s\n' "About to install third-party Taste Skill from https://github.com/Leonxlnx/taste-skill"
printf '%s\n' "This is for your local AI coding assistant, not the CropWise web app."
printf '%s\n' "Review the official source before continuing:"
printf '%s\n' "https://github.com/Leonxlnx/taste-skill/tree/main/skills/taste-skill"
read -r -p "Install official Taste Skill in this project? [y/N] " reply
[[ "$reply" == "y" || "$reply" == "Y" ]] || exit 0
npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"
echo "Installed if the skills CLI reported success. Restart your coding agent to load it."
