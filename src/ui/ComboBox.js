import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import { Input } from '@camunda/design-system';

/**
 * A text input suggesting options, while accepting any value.
 */
export default function ComboBox(props) {
  const {
    id,
    onChange,
    options = [],
    value = '',
    ...restProps
  } = props;

  const generatedId = useId();
  const listboxId = `${ id || generatedId }-listbox`;

  const rootRef = useRef();
  const listboxRef = useRef();

  const [ open, setOpen ] = useState(false);
  const [ activeIndex, setActiveIndex ] = useState(-1);
  const [ query, setQuery ] = useState('');
  const [ listboxLayout, setListboxLayout ] = useState({
    openAbove: false,
    maxHeight: 180
  });

  const filteredOptions = options.filter(option => {
    return option.toLowerCase().includes(query.toLowerCase());
  });

  const expanded = open && filteredOptions.length > 0;

  const close = () => {
    setOpen(false);
    setActiveIndex(-1);
    setQuery('');
  };

  const reopen = () => {
    setQuery('');
    setOpen(true);
    setActiveIndex(-1);
  };

  useLayoutEffect(() => {
    if (!expanded) {
      return;
    }

    const updateLayout = () => {
      const bounds = getClippingBounds(rootRef.current);
      const rootBounds = rootRef.current.getBoundingClientRect();
      const spaceAbove = rootBounds.top - bounds.top - 2;
      const spaceBelow = bounds.bottom - rootBounds.bottom - 2;
      const preferredHeight = Math.min(listboxRef.current.scrollHeight, 180);
      const openAbove = spaceBelow < preferredHeight && spaceAbove > spaceBelow;

      setListboxLayout({
        openAbove,
        maxHeight: Math.max(0, Math.min(180, openAbove ? spaceAbove : spaceBelow))
      });
    };

    updateLayout();

    window.addEventListener('resize', updateLayout);
    document.addEventListener('scroll', updateLayout, true);

    return () => {
      window.removeEventListener('resize', updateLayout);
      document.removeEventListener('scroll', updateLayout, true);
    };
  }, [ expanded, filteredOptions.length ]);

  useEffect(() => {
    const handlePointerDown = event => {
      if (!rootRef.current?.contains(event.target)) {
        close();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);

    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  const selectOption = option => {
    onChange(option);
    close();
  };

  const handleKeyDown = event => {
    if (event.key === 'Escape' && expanded) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'ArrowDown' && filteredOptions.length) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex(index => Math.min(index + 1, filteredOptions.length - 1));
    } else if (event.key === 'ArrowUp' && filteredOptions.length) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex(index => index <= 0 ? filteredOptions.length - 1 : index - 1);
    } else if (event.key === 'Enter' && open && activeIndex >= 0) {
      event.preventDefault();
      selectOption(filteredOptions[ activeIndex ]);
    }
  };

  return (
    <div className="bio-credential-editor-combobox" ref={ rootRef }>
      <Input
        { ...restProps }
        id={ id }
        type="text"
        role="combobox"
        value={ value }
        aria-autocomplete="list"
        aria-controls={ listboxId }
        aria-expanded={ expanded }
        aria-activedescendant={ activeIndex >= 0 ? `${ listboxId }-option-${ activeIndex }` : undefined }
        onChange={ event => {
          onChange(event.target.value);
          setQuery(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        } }
        onFocus={ reopen }
        onClick={ reopen }
        onBlur={ close }
        onKeyDown={ handleKeyDown }
      />
      { expanded && (
        <ul
          className={
            'bio-credential-editor-combobox-options' + (listboxLayout.openAbove ? ' open-above' : '')
          }
          id={ listboxId }
          ref={ listboxRef }
          role="listbox"
          style={ { maxHeight: listboxLayout.maxHeight } }
        >
          { filteredOptions.map((option, index) => (
            <li
              className={ 'bio-credential-editor-combobox-option' + (index === activeIndex ? ' active' : '') }
              id={ `${ listboxId }-option-${ index }` }
              key={ option }
              role="option"
              aria-selected={ option === value }
              onMouseDown={ event => event.preventDefault() }
              onClick={ () => selectOption(option) }
            >
              { option }
            </li>
          )) }
        </ul>
      ) }
    </div>
  );
}


// helpers //////////

function getClippingBounds(element) {
  const bounds = {
    top: 0,
    bottom: window.innerHeight
  };

  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const style = window.getComputedStyle(parent);

    if (/(auto|clip|hidden|scroll)/.test(`${ style.overflow } ${ style.overflowY }`)) {
      const parentBounds = parent.getBoundingClientRect();

      bounds.top = Math.max(bounds.top, parentBounds.top);
      bounds.bottom = Math.min(bounds.bottom, parentBounds.bottom);
    }
  }

  return bounds;
}
