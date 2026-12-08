import { useEffect, useRef, useState } from 'react';
import { DevToolbar } from './DevToolbar';
import { previewUrl, readSelection, selectionParams, type Selection } from './registry';

export function MockupPreview() {
  const [selection, setSelection] = useState(() => readSelection(location.search));
  const [opened, setOpened] = useState(true);
  const [reset, setReset] = useState(0);
  const pageSelections = useRef<Record<string, Selection>>({});
  useEffect(() => {
    const onPop = () => setSelection(readSelection(location.search));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  function update(next: Selection) {
    pageSelections.current[next.page] = next;
    history.pushState(null, '', `?${selectionParams(next)}`);
    setSelection(next);
  }
  function changePage(page: string) {
    pageSelections.current[selection.page] = selection;
    update(pageSelections.current[page] ?? readSelection(`?page=${page}`));
  }
  const url = previewUrl(selection);
  return <div className="dev-preview">
    <iframe key={`${url}-${reset}`} src={url} title={`${selection.page} / ${selection.variant} / ${selection.state}`} className="dev-preview-frame"/>
    <DevToolbar selection={selection} opened={opened} onToggle={() => setOpened(!opened)} onPage={changePage} onChange={update} onReset={() => setReset(value => value + 1)}/>
  </div>;
}
