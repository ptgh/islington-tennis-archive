import { useRef, type KeyboardEvent } from 'react';
import { Icon } from './Icon';

export function focusFirstResult(list: HTMLElement | null, selector: string) {
  const first = list?.querySelector<HTMLButtonElement>(selector);
  first?.focus({preventScroll:true});
  first?.scrollIntoView({block:'start'});
}

export function DirectorySearch({id, label, value, onChange, onSearch, jump, className = 'search-box', placeholder = label}: {
  id: string; label: string; className?: string; placeholder?: string; value: string; onChange: (value: string) => void;
  onSearch?: () => void;
  jump?: {count:number; text:string; label:string};
}) {
  const input = useRef<HTMLInputElement>(null);
  const clear = useRef<HTMLButtonElement>(null);
  const field = <div className={className}>
    <Icon name="search" size={18}/>
    <input id={id} ref={input} type="search" aria-label={label} placeholder={placeholder}
      value={value} onChange={event => onChange(event.target.value)}
      enterKeyHint={onSearch ? 'search' : undefined}
      onKeyDown={event => {
        if (!onSearch || event.key !== 'Enter' || event.nativeEvent.isComposing || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        // Keep the query and zero count together above the fold on short sheets.
        if (jump?.count === 0 && clear.current) {
          clear.current.focus({preventScroll:true});
          clear.current.scrollIntoView({block:'nearest'});
          return;
        }
        onSearch();
      }}/>
    {value && <button ref={clear} aria-label="Clear search" className="clear-search" onClick={() => {
      onChange('');
      input.current?.focus({preventScroll:true});
    }}><Icon name="close" size={16}/></button>}
  </div>;
  if (!jump) return field;
  return <div className="court-search-line">
    {field}
    <button className="jump-to-courts" disabled={!jump.count} aria-label={jump.label} onClick={onSearch}>
      {jump.text} {jump.count > 0 && <Icon name="arrow" size={15} style={{rotate:'90deg'}}/>}
    </button>
  </div>;
}

// These map lists use native buttons, so Tab and activation still work normally.
export function mapResultKeys(event: KeyboardEvent<HTMLElement>, selector = 'li button') {
  if (event.nativeEvent.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
  const {target,key,currentTarget} = event;
  const searching = target instanceof HTMLInputElement;
  if (key !== 'ArrowDown' && key !== 'ArrowUp' && !(searching && key === 'Enter')) return;
  const rows = Array.from(currentTarget.querySelectorAll<HTMLButtonElement>(selector));
  const index = rows.findIndex(row => row === target);
  if (!rows.length || (!searching && index < 0)) return;
  event.preventDefault();
  if (key === 'Enter') rows[0].click();
  else if (key === 'ArrowDown') rows[index+1]?.focus();
  else if (index > 0) rows[index-1].focus();
  else if (searching) rows[rows.length-1].focus();
  else currentTarget.querySelector('input')?.focus();
}
