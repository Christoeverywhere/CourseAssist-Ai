# Course Assist AI

AI-assisted Chrome extension for inspecting online course content and conducting authorized security research on course-enforcement controls.

## MVP
- Chrome Manifest V3 extension using WXT, React, and TypeScript.
- Read-only extraction of lesson headings, readable text, and available caption references.
- Bring-your-own-key AI provider architecture (credentials stay local).
- Local mock course platform for reproducible enforcement-security tests.
- Audit-friendly reports and defensive recommendations.

## Development
Requirements: Node.js 20.19+ and npm 10+.

```bash
npm install
npm run dev
npm run typecheck
npm test
npm run build
```

Load `.output/chrome-mv3` at `chrome://extensions` with Developer mode enabled. The initial side panel registration is part of Milestone 1.

## Security scope
Live-site inspection is read-only by default. Do not forge completion, alter learner records, evade access controls, probe production endpoints, or submit graded assessments. Any state-changing security test requires explicit written authorization covering that exact action, account, course, and test window. Reproduce weaknesses in the local mock platform.

See [docs/authorization-scope.md](docs/authorization-scope.md).
