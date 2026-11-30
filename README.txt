Open index.html in Chrome after extracting all files. Keep files together. For deployment, upload contents into the development branch root, not main. Live RPC requires Internet and may reject file:// origins or rate-limit. No payments, accounts or monitoring backend. Research pricing is proposed. Original SVG is conceptual. Existing inspector source adapted from prior preview.

v0.2.0-rc1 — Research snapshot update
- Open Intelligence, enter a valid mint and choose network, then inspect.
- Research report opens a printable HTML report in a new tab; use browser Print / Save as PDF if desired. JSON export remains available. Sample data cannot be exported.
- Concentration uses the documented commitment-only RPC configuration. Older, empty or inconsistent account snapshots are rejected; mint results remain available if concentration fails.
- Validation: six pages' local file references and unique IDs checked, JavaScript syntax checked, six mocked JavaScript test scenarios passed. Browser rendering, real RPC and actual print/download behavior remain unverified.
- Deploy only to a development branch initially. Extract the ZIP, upload the files (not the ZIP) into the branch root, and commit. Do not replace the current production branch until manual testing is complete.
- Commercial services are proposed, not live. No payments, authentication or recurring monitoring included.
