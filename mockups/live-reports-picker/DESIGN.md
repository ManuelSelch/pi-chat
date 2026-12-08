# Activity project picker
- Revision: 4. Status: approved. User: "I dont need the folder paths. rest approved. implement". Approval covers the reviewed picker with folder paths removed.
- Preserves [approved revision 2](../live-reports/DESIGN.md) in its original directory; other report design and smooth charts unchanged.
- Replace native project selector with a compact Mantine combobox. Search opens focused; filter project names only. Do not display or search folder paths.
- Keep All projects and Current session pinned above a project-only scroll region capped at 280px. Dropdown width 360px, bounded to viewport; trigger truncates long names.
- Project rows show names only; duplicate names remain distinct options keyed by project identity. Selected option has a checkmark. Arrow keys / Enter select; Escape and outside click dismiss. Search resets when closing.
- 80 deterministic sample projects include duplicate names and long labels. Each maps onto one of three illustrative chart datasets; this is picker interaction design, not actual project telemetry.
- Existing mockup states and split mode remain available. No production changes in this iteration; full implementation verification and Home scenario approval remain pending.
