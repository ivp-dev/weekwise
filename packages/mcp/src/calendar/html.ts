import viewScript from "../../build/view/calendar.js?raw";
import viewStyles from "../../build/view/calendar.css?raw";

/** The calendar view as one HTML document: the host loads it into a sandboxed iframe without network access. */
export function getCalendarViewHtml(): string {
  // a "</script>" inside the bundle would end the script element early
  const script = viewScript.replaceAll("</script", "<\\/script");
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${viewStyles}</style>
</head>
<body>
<div id="app"></div>
<script>${script}</script>
</body>
</html>`;
}
