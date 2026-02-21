# 🤖 JR Developer

**AI Junior Developer Assistant** — A CLI tool that reads Azure DevOps work items, generates implementation plans using AI, and executes them with your approval.

## Features

- 🔗 **Azure DevOps Integration** — Fetches bugs, user stories, and tasks directly
- 🧠 **AI-Powered Planning** — Uses OpenRouter (`openrouter/auto`) for intelligent model selection
- ✅ **Approval Workflow** — Review and approve plans before any code is written
- ⚡ **Automated Execution** — Generates code, creates files, handles modifications
- 🔧 **Roadblock Handling** — AI-assisted debugging when steps fail
- 🌿 **Git Automation** — Branch creation, commits, push, and PR creation

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Configure
```bash
cp .env.example .env
```

Edit `.env` with your credentials:
| Variable | Description |
|---|---|
| `OPENROUTER_API_KEY` | Get at [openrouter.ai/keys](https://openrouter.ai/keys) |
| `AZURE_DEVOPS_ORG` | e.g. `https://dev.azure.com/myorg` |
| `AZURE_DEVOPS_PAT` | Personal Access Token with Work Items + Code scope |
| `AZURE_DEVOPS_PROJECT` | Your project name |

### 3. Validate config
```bash
npx ts-node src/index.ts config
```

### 4. Use it
```bash
# List open work items
npx ts-node src/index.ts list
npx ts-node src/index.ts list --type Bug

# Generate a plan for a work item
npx ts-node src/index.ts plan 12345

# Full workflow: analyze → plan → approve → execute → commit → PR
npx ts-node src/index.ts work 12345 --repo MyRepo
```

## Commands

| Command | Description |
|---|---|
| `jr config` | Validate config and test API connections |
| `jr list [--type] [--state]` | List work items from Azure DevOps |
| `jr plan <id>` | Analyze work item and generate plan only |
| `jr work <id> [--repo] [--base-branch]` | Full workflow: fetch → plan → execute → PR |
| `jr pr <id> --repo <name>` | Create a Pull Request manually for current branch |
| `jr state <id> <state>` | Update work item state (e.g., Active, Resolved) |
| `jr repro <id>` | Generate a reproduction script for a bug |

## Architecture

```
src/
├── index.ts              # CLI entry point (Commander.js)
├── config.ts             # Environment configuration
├── llm/openrouter.ts     # OpenRouter API client
├── azure/
│   ├── client.ts         # Azure DevOps connection
│   ├── workitems.ts      # Work item operations
│   └── pr.ts             # Pull request creation
├── agents/
│   ├── planner.ts        # AI planning agent
│   ├── executor.ts       # Code execution agent
│   └── roadblock.ts      # Error handling agent
├── workflow/approval.ts  # Interactive approval
├── git/operations.ts     # Git branch/commit/push
└── utils/
    ├── logger.ts         # Colored console output
    └── prompts.ts        # LLM prompt templates
```

## License

MIT
