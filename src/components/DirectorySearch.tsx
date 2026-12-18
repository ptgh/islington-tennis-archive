import { useRef } from 'react';
import { Icon } from './Icon';

export function DirectorySearch({id, label, value, onChange}: {
  id: string; label: string; value: string; onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return <div className="search-box">
    <Icon name="search" size={18}/>
    <input id={id} ref={input} type="search" aria-label={label} placeholder={label}
      value={value} onChange={event => onChange(event.target.value)}/>
    {value && <button aria-label="Clear search" className="clear-search" onClick={() => {
      onChange('');
      input.current?.focus({preventScroll:true});
    }}><Icon name="close" size={16}/></button>}
  </div>;
}
