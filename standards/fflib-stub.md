# Org standards (POC stub)

Replace this folder with your team’s **golden samples** (Selectors, Services, Domain, Unit of Work).

## POC placeholders

- Prefer **fflib** layering where applicable: Selector / Domain / Service.
- Naming: `*_Selector`, `*_Service`, `*_Domain` per team convention.
- Bulkify all Apex entry points; no SOQL or DML in loops.
- Use `WITH SECURITY_ENFORCED` or explicit `stripInaccessible` where required by org policy.
