import type { Exercise } from "./exercises.js";

/** Small application-core builds for interview practice (no DOM or network required). */
export const applicationExercises: readonly Exercise[] = [
  {
    "id": "issue-tracker-service",
    "title": "Build an issue tracker service",
    "category": "Application building",
    "difficulty": "Medium",
    "description": "Interview simulation (5 min clarify, 45 min build, 5 min discuss). Create an in-memory issue tracker with an API rather than a single algorithm. Implement createIssueTracker() with add(title, priority?), get(id), update(id, changes), list(status?) and summary(). Issues have numeric IDs, title, status (todo/doing/done) and priority (low/normal/high). Design the data model, state transitions and error handling before coding.",
    "constraints": "IDs start at 1 and increase per instance. New issues start in todo with normal priority. Trim titles; an empty title throws Error. Invalid priority or status throws RangeError; failed updates must not mutate existing data. Missing IDs return null. list returns creation order and can filter by status. Return copies of issue objects to protect internal state. summary counts current issues by status. No server/DB needed: this is an application-core exercise. Discuss how to expose HTTP endpoints and persist data in a real app.",
    "examples": [
      {
        "input": "const b=createIssueTracker(); b.add(\" Fix login \")",
        "output": "{id:1,title:\"Fix login\",status:\"todo\",priority:\"normal\"}"
      },
      {
        "input": "b.update(1,{status:\"done\"}); b.summary()",
        "output": "{todo:0,doing:0,done:1}"
      }
    ],
    "hint": "Start with your public interface and an internal Map<number,Issue>. Implement add/get/list first, then make updates atomic by validating a proposed next state before storing it. Return shallow copies.",
    "starter": {
      "ts": "type IssueStatus = \"todo\" | \"doing\" | \"done\";\ntype IssuePriority = \"low\" | \"normal\" | \"high\";\ninterface Issue {\n  id: number;\n  title: string;\n  status: IssueStatus;\n  priority: IssuePriority;\n}\ntype IssueChanges = Partial<Pick<Issue, \"title\" | \"status\" | \"priority\">>;\ninterface IssueTracker {\n  add(title: string, priority?: IssuePriority): Issue;\n  get(id: number): Issue | null;\n  update(id: number, changes: IssueChanges): Issue | null;\n  list(status?: IssueStatus): Issue[];\n  summary(): Record<IssueStatus, number>;\n}\n\nfunction createIssueTracker(): IssueTracker {\n  // TODO: Maintain independent state for each tracker.\n  // Implement validation, IDs, updates, listing and summary.\n  return {\n    add(title, priority = \"normal\") {\n      return { id: 0, title, status: \"todo\", priority };\n    },\n    get(id) { return null; },\n    update(id, changes) { return null; },\n    list(status) { return []; },\n    summary() { return { todo: 0, doing: 0, done: 0 }; },\n  };\n}\n\nconst board = createIssueTracker();\nconsole.log(board.add(\"Fix login\"));",
      "js": "function createIssueTracker() {\n  // TODO: Maintain independent state for each tracker.\n  // Implement validation, IDs, updates, listing and summary.\n  return {\n    add(title, priority = \"normal\") {\n      return { id: 0, title, status: \"todo\", priority };\n    },\n    get(id) { return null; },\n    update(id, changes) { return null; },\n    list(status) { return []; },\n    summary() { return { todo: 0, doing: 0, done: 0 }; },\n  };\n}\n\nconst board = createIssueTracker();\nconsole.log(board.add(\"Fix login\"));"
    },
    "solution": {
      "ts": "type IssueStatus = \"todo\" | \"doing\" | \"done\";\ntype IssuePriority = \"low\" | \"normal\" | \"high\";\ninterface Issue {\n  id: number;\n  title: string;\n  status: IssueStatus;\n  priority: IssuePriority;\n}\ntype IssueChanges = Partial<Pick<Issue, \"title\" | \"status\" | \"priority\">>;\ninterface IssueTracker {\n  add(title: string, priority?: IssuePriority): Issue;\n  get(id: number): Issue | null;\n  update(id: number, changes: IssueChanges): Issue | null;\n  list(status?: IssueStatus): Issue[];\n  summary(): Record<IssueStatus, number>;\n}\n\nfunction createIssueTracker(): IssueTracker {\n  let nextId = 1;\n  const stored = new Map<number, Issue>();\n  const copy = (issue: Issue): Issue => ({ ...issue });\n  const validStatus = (status: unknown): status is IssueStatus =>\n    status === \"todo\" || status === \"doing\" || status === \"done\";\n  const validPriority = (priority: unknown): priority is IssuePriority =>\n    priority === \"low\" || priority === \"normal\" || priority === \"high\";\n  const cleanTitle = (title: string): string => {\n    const value = title.trim();\n    if (!value) throw new Error(\"Title is required\");\n    return value;\n  };\n\n  return {\n    add(title, priority = \"normal\") {\n      const cleaned = cleanTitle(title);\n      if (!validPriority(priority)) throw new RangeError(\"Invalid priority\");\n      const issue: Issue = { id: nextId++, title: cleaned, status: \"todo\", priority };\n      stored.set(issue.id, issue);\n      return copy(issue);\n    },\n    get(id) {\n      const found = stored.get(id);\n      return found ? copy(found) : null;\n    },\n    update(id, changes) {\n      const current = stored.get(id);\n      if (!current) return null;\n      const title = changes.title === undefined ? current.title : cleanTitle(changes.title);\n      const status = changes.status ?? current.status;\n      const priority = changes.priority ?? current.priority;\n      if (!validStatus(status)) throw new RangeError(\"Invalid status\");\n      if (!validPriority(priority)) throw new RangeError(\"Invalid priority\");\n      const updated: Issue = { id, title, status, priority };\n      stored.set(id, updated);\n      return copy(updated);\n    },\n    list(status) {\n      return [...stored.values()]\n        .filter((issue) => status === undefined || issue.status === status)\n        .map(copy);\n    },\n    summary() {\n      const totals: Record<IssueStatus, number> = { todo: 0, doing: 0, done: 0 };\n      for (const issue of stored.values()) totals[issue.status]++;\n      return totals;\n    },\n  };\n}\n\nconst board = createIssueTracker();\nconsole.log(board.add(\"Fix login\"));",
      "js": "function createIssueTracker() {\n  let nextId = 1;\n  const stored = new Map();\n  const copy = (issue) => ({ ...issue });\n  const validStatus = (status) =>\n    status === \"todo\" || status === \"doing\" || status === \"done\";\n  const validPriority = (priority) =>\n    priority === \"low\" || priority === \"normal\" || priority === \"high\";\n  const cleanTitle = (title) => {\n    const value = title.trim();\n    if (!value) throw new Error(\"Title is required\");\n    return value;\n  };\n\n  return {\n    add(title, priority = \"normal\") {\n      const cleaned = cleanTitle(title);\n      if (!validPriority(priority)) throw new RangeError(\"Invalid priority\");\n      const issue = { id: nextId++, title: cleaned, status: \"todo\", priority };\n      stored.set(issue.id, issue);\n      return copy(issue);\n    },\n    get(id) {\n      const found = stored.get(id);\n      return found ? copy(found) : null;\n    },\n    update(id, changes) {\n      const current = stored.get(id);\n      if (!current) return null;\n      const title = changes.title === undefined ? current.title : cleanTitle(changes.title);\n      const status = changes.status ?? current.status;\n      const priority = changes.priority ?? current.priority;\n      if (!validStatus(status)) throw new RangeError(\"Invalid status\");\n      if (!validPriority(priority)) throw new RangeError(\"Invalid priority\");\n      const updated = { id, title, status, priority };\n      stored.set(id, updated);\n      return copy(updated);\n    },\n    list(status) {\n      return [...stored.values()]\n        .filter((issue) => status === undefined || issue.status === status)\n        .map(copy);\n    },\n    summary() {\n      const totals = { todo: 0, doing: 0, done: 0 };\n      for (const issue of stored.values()) totals[issue.status]++;\n      return totals;\n    },\n  };\n}\n\nconst board = createIssueTracker();\nconsole.log(board.add(\"Fix login\"));"
    },
    "tests": [
      {
        "name": "Create an issue with normalized title and defaults",
        "expression": "(() => { const b = createIssueTracker(); return b.add(\"  Fix login  \"); })()",
        "expected": {
          "id": 1,
          "title": "Fix login",
          "status": "todo",
          "priority": "normal"
        }
      },
      {
        "name": "Stable incrementing IDs and custom priority",
        "expression": "(() => { const b = createIssueTracker(); b.add(\"First\"); return b.add(\"Second\",\"high\"); })()",
        "expected": {
          "id": 2,
          "title": "Second",
          "status": "todo",
          "priority": "high"
        }
      },
      {
        "name": "Update title, status and priority; summarize current state",
        "expression": "(() => { const b=createIssueTracker(); b.add(\"Old\"); b.add(\"Other\"); const item=b.update(1,{title:\"  New  \",status:\"done\",priority:\"low\"}); return [item,b.summary()]; })()",
        "expected": [
          {
            "id": 1,
            "title": "New",
            "status": "done",
            "priority": "low"
          },
          {
            "todo": 1,
            "doing": 0,
            "done": 1
          }
        ]
      },
      {
        "name": "Filter by status while retaining creation order",
        "expression": "(() => { const b=createIssueTracker(); b.add(\"Alpha\"); b.add(\"Beta\"); b.add(\"Gamma\"); b.update(1,{status:\"doing\"}); b.update(3,{status:\"doing\"}); return [b.list(\"doing\").map(x=>x.title),b.list().map(x=>x.id)]; })()",
        "expected": [
          [
            "Alpha",
            "Gamma"
          ],
          [
            1,
            2,
            3
          ]
        ]
      },
      {
        "name": "Unknown IDs are not created by reads or updates",
        "expression": "(() => { const b=createIssueTracker(); return [b.get(404),b.update(404,{status:\"done\"}),b.summary()]; })()",
        "expected": [
          null,
          null,
          {
            "todo": 0,
            "doing": 0,
            "done": 0
          }
        ]
      },
      {
        "name": "Reject empty titles and leave existing data unchanged",
        "expression": "(() => { const b=createIssueTracker(); const errors=[]; try{b.add(\"   \")}catch(e){errors.push(e instanceof Error)} b.add(\"Valid\"); try{b.update(1,{title:\" \"})}catch(e){errors.push(e instanceof Error)} return [errors,b.get(1),b.list().length]; })()",
        "expected": [
          [
            true,
            true
          ],
          {
            "id": 1,
            "title": "Valid",
            "status": "todo",
            "priority": "normal"
          },
          1
        ]
      },
      {
        "name": "Return copies so callers cannot mutate internal state",
        "expression": "(() => { const b=createIssueTracker(); const first=b.add(\"Keep\"); first.title=\"Modified\"; const second=b.get(1); second.title=\"Changed\"; const list=b.list(); list[0].status=\"done\"; return [b.get(1),b.summary()]; })()",
        "expected": [
          {
            "id": 1,
            "title": "Keep",
            "status": "todo",
            "priority": "normal"
          },
          {
            "todo": 1,
            "doing": 0,
            "done": 0
          }
        ]
      },
      {
        "name": "Separate instances start with independent state",
        "expression": "(() => { const a=createIssueTracker(); const b=createIssueTracker(); a.add(\"Only A\"); return [a.list().length,b.list().length,b.add(\"Only B\").id]; })()",
        "expected": [
          1,
          0,
          1
        ]
      },
      {
        "name": "Reject unsupported priorities and statuses without corrupting data",
        "expression": "(() => { const b=createIssueTracker(); b.add(\"Valid\"); const errors=[]; try{b.add(\"Bad\",\"urgent\")}catch(e){errors.push(e instanceof RangeError)} try{b.update(1,{status:\"archived\"})}catch(e){errors.push(e instanceof RangeError)} return [errors,b.get(1),b.list().length]; })()",
        "expected": [
          [
            true,
            true
          ],
          {
            "id": 1,
            "title": "Valid",
            "status": "todo",
            "priority": "normal"
          },
          1
        ]
      }
    ]
  },
  {
    "id": "site-health-monitor",
    "title": "Build a site health monitor",
    "category": "Application building",
    "difficulty": "Medium",
    "description": "Interview simulation (5 min clarify, 45 min build, 5 min discuss). Implement createSiteMonitor(probe), a small asynchronous service that scans URLs through an injected probe(url) dependency. Expose scan(urls), latest(), and summary(). The probe resolves to {status,durationMs}, or rejects for a network failure. Decide how to normalize input, represent success/failure and generate a report that a UI or API could consume.",
    "constraints": "Support only absolute http/https URLs. Normalize using URL (including lowercase host), discard fragments and de-duplicate valid normalized URLs in first-seen order. Report invalid input as {url: original, ok:false, status:null, durationMs:null, error:'Invalid URL'} without probing it. A 200–399 response is up; other HTTP statuses are down with error:null. For a thrown Error, preserve its message; otherwise use 'Request failed'. Each scan replaces the stored report. Return copies. summary is {total,up,down,avgDurationMs} where average is rounded to the nearest integer for healthy sites only, or null if none. No actual fetch/network required: the dependency is provided for deterministic practice. Discuss how to add concurrency and scheduling in a real service.",
    "examples": [
      {
        "input": "await createSiteMonitor(async()=>({status:200,durationMs:12})).scan([\"https://EXAMPLE.com#top\"])",
        "output": "[{url:\"https://example.com/\",ok:true,status:200,durationMs:12,error:null}]"
      },
      {
        "input": "monitor.summary() after a scan with HTTP 200 and 503",
        "output": "{total:2,up:1,down:1,avgDurationMs:<healthy duration>}"
      }
    ],
    "hint": "Separate URL validation/normalization from probing. Use an ordered Set to skip duplicates and catch errors per URL so one failure does not abort a scan. Keep latest report in the closure; derive summary from it.",
    "starter": {
      "ts": "interface ProbeResponse {\n  status: number;\n  durationMs: number;\n}\ninterface SiteResult {\n  url: string;\n  ok: boolean;\n  status: number | null;\n  durationMs: number | null;\n  error: string | null;\n}\ninterface SiteSummary {\n  total: number;\n  up: number;\n  down: number;\n  avgDurationMs: number | null;\n}\ninterface SiteMonitor {\n  scan(urls: readonly string[]): Promise<SiteResult[]>;\n  latest(): SiteResult[];\n  summary(): SiteSummary;\n}\n\nfunction createSiteMonitor(probe: (url: string) => Promise<ProbeResponse>): SiteMonitor {\n  // TODO: Normalize and de-duplicate sites, run the injected probe,\n  // record failures, and expose a report and summary.\n  return {\n    async scan(urls) { return []; },\n    latest() { return []; },\n    summary() { return { total: 0, up: 0, down: 0, avgDurationMs: null }; },\n  };\n}\n\nvoid createSiteMonitor(async () => ({ status: 200, durationMs: 12 }))\n  .scan([\"https://example.com\"])\n  .then(results => console.log(results));",
      "js": "function createSiteMonitor(probe) {\n  // TODO: Normalize and de-duplicate sites, run the injected probe,\n  // record failures, and expose a report and summary.\n  return {\n    async scan(urls) { return []; },\n    latest() { return []; },\n    summary() { return { total: 0, up: 0, down: 0, avgDurationMs: null }; },\n  };\n}\n\nvoid createSiteMonitor(async () => ({ status: 200, durationMs: 12 }))\n  .scan([\"https://example.com\"])\n  .then(results => console.log(results));"
    },
    "solution": {
      "ts": "interface ProbeResponse {\n  status: number;\n  durationMs: number;\n}\ninterface SiteResult {\n  url: string;\n  ok: boolean;\n  status: number | null;\n  durationMs: number | null;\n  error: string | null;\n}\ninterface SiteSummary {\n  total: number;\n  up: number;\n  down: number;\n  avgDurationMs: number | null;\n}\ninterface SiteMonitor {\n  scan(urls: readonly string[]): Promise<SiteResult[]>;\n  latest(): SiteResult[];\n  summary(): SiteSummary;\n}\n\nfunction createSiteMonitor(probe: (url: string) => Promise<ProbeResponse>): SiteMonitor {\n  let report: SiteResult[] = [];\n  const copy = (result: SiteResult): SiteResult => ({ ...result });\n\n  return {\n    async scan(urls) {\n      const seen = new Set<string>();\n      const results: SiteResult[] = [];\n      for (const raw of urls) {\n        let url: string;\n        try {\n          const parsed = new URL(raw);\n          if (parsed.protocol !== \"https:\" && parsed.protocol !== \"http:\") {\n            throw new Error(\"Unsupported protocol\");\n          }\n          parsed.hash = \"\";\n          url = parsed.href;\n        } catch {\n          results.push({\n            url: raw, ok: false, status: null,\n            durationMs: null, error: \"Invalid URL\",\n          });\n          continue;\n        }\n        if (seen.has(url)) continue;\n        seen.add(url);\n        try {\n          const response = await probe(url);\n          results.push({\n            url,\n            ok: response.status >= 200 && response.status < 400,\n            status: response.status,\n            durationMs: response.durationMs,\n            error: null,\n          });\n        } catch (error) {\n          results.push({\n            url, ok: false, status: null, durationMs: null,\n            error: error instanceof Error ? error.message : \"Request failed\",\n          });\n        }\n      }\n      report = results.map(copy);\n      return results.map(copy);\n    },\n    latest() {\n      return report.map(copy);\n    },\n    summary() {\n      const healthy = report.filter((item) => item.ok);\n      const sumMs = healthy.reduce((sum, item) => sum + (item.durationMs ?? 0), 0);\n      return {\n        total: report.length,\n        up: healthy.length,\n        down: report.length - healthy.length,\n        avgDurationMs: healthy.length > 0 ? Math.round(sumMs / healthy.length) : null,\n      };\n    },\n  };\n}\n\nvoid createSiteMonitor(async () => ({ status: 200, durationMs: 12 }))\n  .scan([\"https://example.com\"])\n  .then(results => console.log(results));",
      "js": "function createSiteMonitor(probe) {\n  let report = [];\n  const copy = (result) => ({ ...result });\n\n  return {\n    async scan(urls) {\n      const seen = new Set();\n      const results = [];\n      for (const raw of urls) {\n        let url;\n        try {\n          const parsed = new URL(raw);\n          if (parsed.protocol !== \"https:\" && parsed.protocol !== \"http:\") {\n            throw new Error(\"Unsupported protocol\");\n          }\n          parsed.hash = \"\";\n          url = parsed.href;\n        } catch {\n          results.push({\n            url: raw, ok: false, status: null,\n            durationMs: null, error: \"Invalid URL\",\n          });\n          continue;\n        }\n        if (seen.has(url)) continue;\n        seen.add(url);\n        try {\n          const response = await probe(url);\n          results.push({\n            url,\n            ok: response.status >= 200 && response.status < 400,\n            status: response.status,\n            durationMs: response.durationMs,\n            error: null,\n          });\n        } catch (error) {\n          results.push({\n            url, ok: false, status: null, durationMs: null,\n            error: error instanceof Error ? error.message : \"Request failed\",\n          });\n        }\n      }\n      report = results.map(copy);\n      return results.map(copy);\n    },\n    latest() {\n      return report.map(copy);\n    },\n    summary() {\n      const healthy = report.filter((item) => item.ok);\n      const sumMs = healthy.reduce((sum, item) => sum + (item.durationMs ?? 0), 0);\n      return {\n        total: report.length,\n        up: healthy.length,\n        down: report.length - healthy.length,\n        avgDurationMs: healthy.length > 0 ? Math.round(sumMs / healthy.length) : null,\n      };\n    },\n  };\n}\n\nvoid createSiteMonitor(async () => ({ status: 200, durationMs: 12 }))\n  .scan([\"https://example.com\"])\n  .then(results => console.log(results));"
    },
    "tests": [
      {
        "name": "Normalize hostname, remove fragments and de-duplicate",
        "expression": "(async () => { let calls=0; const m=createSiteMonitor(async()=>{calls++;return {status:200,durationMs:10}}); const r=await m.scan([\"https://EXAMPLE.com/a#top\",\"https://example.com/a\"]); return [r,calls]; })()",
        "expected": [
          [
            {
              "url": "https://example.com/a",
              "ok": true,
              "status": 200,
              "durationMs": 10,
              "error": null
            }
          ],
          1
        ]
      },
      {
        "name": "Classify 200 and 302 as healthy; 404 as down",
        "expression": "(async () => { const m=createSiteMonitor(async url=>({status:url.includes(\"/ok\")?200:url.includes(\"/redirect\")?302:404,durationMs:url.includes(\"/ok\")?10:20})); await m.scan([\"https://a.test/ok\",\"https://a.test/redirect\",\"https://a.test/missing\"]); return [m.latest().map(r=>r.ok),m.summary()]; })()",
        "expected": [
          [
            true,
            true,
            false
          ],
          {
            "total": 3,
            "up": 2,
            "down": 1,
            "avgDurationMs": 15
          }
        ]
      },
      {
        "name": "Keep going when a probe rejects",
        "expression": "(async () => { const m=createSiteMonitor(async url=>{if(url.includes(\"bad\"))throw Error(\"offline\");return {status:204,durationMs:5}}); return await m.scan([\"https://bad.test\",\"https://ok.test\"]); })()",
        "expected": [
          {
            "url": "https://bad.test/",
            "ok": false,
            "status": null,
            "durationMs": null,
            "error": "offline"
          },
          {
            "url": "https://ok.test/",
            "ok": true,
            "status": 204,
            "durationMs": 5,
            "error": null
          }
        ]
      },
      {
        "name": "Reject invalid and non-HTTP URLs without calling probe",
        "expression": "(async () => { let calls=0; const m=createSiteMonitor(async()=>{calls++;return {status:200,durationMs:1}}); const r=await m.scan([\"not a url\",\"ftp://example.com\",\"https://valid.test\"]); return [r.map(x=>[x.url,x.error]),calls]; })()",
        "expected": [
          [
            [
              "not a url",
              "Invalid URL"
            ],
            [
              "ftp://example.com",
              "Invalid URL"
            ],
            [
              "https://valid.test/",
              null
            ]
          ],
          1
        ]
      },
      {
        "name": "Second scan replaces the previous report",
        "expression": "(async () => { const m=createSiteMonitor(async()=>({status:200,durationMs:7})); await m.scan([\"https://first.test\",\"https://other.test\"]); await m.scan([\"https://last.test\"]); return [m.latest().map(r=>r.url),m.summary()]; })()",
        "expected": [
          [
            "https://last.test/"
          ],
          {
            "total": 1,
            "up": 1,
            "down": 0,
            "avgDurationMs": 7
          }
        ]
      },
      {
        "name": "Return independent report copies",
        "expression": "(async () => { const m=createSiteMonitor(async()=>({status:200,durationMs:9})); const results=await m.scan([\"https://one.test\"]); results[0].ok=false; const copy=m.latest(); copy[0].durationMs=999; return [m.latest()[0],m.summary()]; })()",
        "expected": [
          {
            "url": "https://one.test/",
            "ok": true,
            "status": 200,
            "durationMs": 9,
            "error": null
          },
          {
            "total": 1,
            "up": 1,
            "down": 0,
            "avgDurationMs": 9
          }
        ]
      },
      {
        "name": "New and all-down monitors have no average",
        "expression": "(async () => { const m=createSiteMonitor(async()=>({status:503,durationMs:100})); const first=m.summary(); await m.scan([\"https://one.test\"]); return [first,m.summary()]; })()",
        "expected": [
          {
            "total": 0,
            "up": 0,
            "down": 0,
            "avgDurationMs": null
          },
          {
            "total": 1,
            "up": 0,
            "down": 1,
            "avgDurationMs": null
          }
        ]
      },
      {
        "name": "Preserve original order despite normalization and duplicates",
        "expression": "(async () => { const m=createSiteMonitor(async()=>({status:201,durationMs:2})); await m.scan([\"http://z.test#x\",\"https://a.test/path\",\"http://z.test/\"]); return m.latest().map(r=>r.url); })()",
        "expected": [
          "http://z.test/",
          "https://a.test/path"
        ]
      },
      {
        "name": "Rounded average includes only healthy probes",
        "expression": "(async () => { let count=0; const m=createSiteMonitor(async()=>{count++; return {status:count===3?500:200,durationMs:count===1?10:count===2?11:1000};}); await m.scan([\"https://a.test\",\"https://b.test\",\"https://c.test\"]); return m.summary(); })()",
        "expected": {
          "total": 3,
          "up": 2,
          "down": 1,
          "avgDurationMs": 11
        }
      }
    ]
  }
];
