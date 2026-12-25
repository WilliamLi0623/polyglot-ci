export type ReleaseSection = {
  language: string;
  heading: string;
  content: string;
};

export function upsertReleaseSections(body: string, sections: ReleaseSection[]): string {
  let result = body.trimEnd();
  for (const section of sections) {
    const block = renderSection(section);
    const startMarker = `<!-- polyglot-ci:${section.language}:start -->`;
    const endMarker = `<!-- polyglot-ci:${section.language}:end -->`;
    const startIndex = result.indexOf(startMarker);
    const endIndex = startIndex >= 0 ? result.indexOf(endMarker, startIndex + startMarker.length) : -1;

    if (startIndex >= 0 && endIndex >= 0) {
      const afterEnd = endIndex + endMarker.length;
      result = `${result.slice(0, startIndex).replace(/\s*$/, '\n\n')}${block}${result.slice(afterEnd).replace(/^\s*/, '')}`.trimEnd();
    } else {
      result = `${result}\n\n${block}`.trimEnd();
    }
  }
  return `${result}\n`;
}

function renderSection(section: ReleaseSection): string {
  const startMarker = `<!-- polyglot-ci:${section.language}:start -->`;
  const endMarker = `<!-- polyglot-ci:${section.language}:end -->`;
  return `${startMarker}\n# ${section.heading}\n\n${section.content.trim()}\n${endMarker}`;
}
