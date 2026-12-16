// Browser-only illustration. No school data is read or persisted.
const root = document.querySelector('#schedule-demo');
if (root) {
  const cells = [...root.querySelectorAll('tbody td')];
  const original = cells.map(cell => cell.innerHTML);
  const buttons = [];
  const status = root.querySelector('#demo-status');
  const confirm = root.querySelector('#demo-confirm');
  const undo = root.querySelector('#demo-undo');
  const dayButtons = [...root.querySelectorAll('[data-days]')];
  const fullButton = root.querySelector('#demo-full');
  const narrow = matchMedia('(max-width: 40rem)');
  const history = [];
  let selected = [], days = [0,1], fullWeek = false, focusIndex = 0;
  const position = index => `周${['一','二','三','四','五'][index % 5]}第${Math.floor(index / 5) + 1}节`;
  const visibleDays = () => narrow.matches && !fullWeek ? days : [0,1,2,3,4];
  function render() {
    if (!visibleDays().includes(focusIndex % 5)) focusIndex = visibleDays()[0];
    buttons.forEach((button,index) => {
      button.setAttribute('aria-pressed', String(selected.includes(index)));
      button.setAttribute('aria-label', `${position(index)}，${button.textContent}`);
      button.tabIndex = index === focusIndex ? 0 : -1;
    });
    confirm.disabled = selected.length !== 2;
    undo.disabled = !history.length;
  }
  function applyDays() {
    const visible = visibleDays();
    root.classList.toggle('compact-demo', narrow.matches && !fullWeek);
    root.querySelectorAll('table tr').forEach(row => [...row.children].forEach((cell,i) => cell.hidden = i > 0 && !visible.includes(i - 1)));
    dayButtons.forEach(button => button.setAttribute('aria-pressed', String(!fullWeek && button.dataset.days === days.join(','))));
    fullButton.setAttribute('aria-pressed', String(fullWeek));
    fullButton.textContent = fullWeek ? '返回分日视图' : '完整周课表';
    render();
  }
  function selectionStatus() {
    const description = index => `${position(index)} ${buttons[index].firstChild.textContent}`;
    status.textContent = selected.length === 2 ? `${description(selected[0])} ↔ ${description(selected[1])}，确认后调换。` : selected.length === 1 ? `已选 ${description(selected[0])}，请选择另一节课，可切换星期。` : '选择一节课，再选择另一节课，预览调换。';
  }
  function snapshot() { return buttons.map(button => button.innerHTML); }
  function restore(data) { buttons.forEach((button,index) => button.innerHTML = data[index]); }
  cells.forEach((cell,index) => {
    const button = document.createElement('button');
    button.type = 'button'; button.innerHTML = original[index]; buttons.push(button);
    button.addEventListener('focus', () => { focusIndex = index; render(); });
    button.addEventListener('click', () => {
      focusIndex = index;
      if (selected.includes(index)) selected = selected.filter(i => i !== index);
      else selected = selected.length < 2 ? [...selected,index] : [index];
      selectionStatus(); render();
    });
    button.addEventListener('keydown', event => {
      const visible = visibleDays(), column = visible.indexOf(index % 5), row = Math.floor(index / 5);
      let target;
      if (event.key === 'ArrowLeft') target = row * 5 + visible[Math.max(0,column - 1)];
      if (event.key === 'ArrowRight') target = row * 5 + visible[Math.min(visible.length - 1,column + 1)];
      if (event.key === 'ArrowUp') target = Math.max(0,row - 1) * 5 + index % 5;
      if (event.key === 'ArrowDown') target = Math.min(5,row + 1) * 5 + index % 5;
      if (event.key === 'Home') target = row * 5 + visible[0];
      if (event.key === 'End') target = row * 5 + visible.at(-1);
      if (event.key === 'Escape') { selected = []; selectionStatus(); render(); event.preventDefault(); }
      if (target !== undefined) { event.preventDefault(); buttons[target].focus(); }
    });
    cell.replaceChildren(button);
  });
  confirm.addEventListener('click', () => {
    if (selected.length !== 2) return;
    const data = snapshot(); history.push([...data]);
    const [a,b] = selected; [data[a],data[b]] = [data[b],data[a]];
    restore(data); selected = []; status.textContent = '示例已调换，可撤销。实际软件会检查冲突并联动相关课表。'; render();
  });
  undo.addEventListener('click', () => {
    if (!history.length) return;
    restore(history.pop()); selected = []; status.textContent = '已撤销示例调换。'; render();
  });
  root.querySelector('#demo-reset').addEventListener('click', () => {
    restore(original); history.length = 0; selected = []; status.textContent = '已重置。选择两节课，试试调换。'; render();
  });
  dayButtons.forEach(button => button.addEventListener('click', () => { days = button.dataset.days.split(',').map(Number); fullWeek = false; applyDays(); }));
  fullButton.addEventListener('click', () => { fullWeek = !fullWeek; applyDays(); });
  narrow.addEventListener('change', applyDays);
  root.querySelector('.demo-controls').hidden = false;
  root.querySelector('.demo-days').hidden = false;
  applyDays();
}
