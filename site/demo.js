// Browser-only illustration. No school data is read or persisted.
const root = document.querySelector('#schedule-demo');
if (root) {
  const cells = [...root.querySelectorAll('tbody td')];
  const original = cells.map(cell => cell.innerHTML);
  const status = root.querySelector('#demo-status');
  const confirm = root.querySelector('#demo-confirm');
  const undo = root.querySelector('#demo-undo');
  const history = [];
  let selected = [];
  const position = index => `周${['一','二','三','四','五'][index % 5]}第${Math.floor(index / 5) + 1}节`;
  function render() {
    cells.forEach((cell,index) => {
      const button = cell.querySelector('button');
      button.setAttribute('aria-pressed', String(selected.includes(index)));
      button.setAttribute('aria-label', `${position(index)}，${button.textContent}`);
    });
    confirm.disabled = selected.length !== 2;
    undo.disabled = !history.length;
  }
  function snapshot() { return cells.map(cell => cell.querySelector('button').innerHTML); }
  function restore(data) { cells.forEach((cell,index) => cell.querySelector('button').innerHTML = data[index]); }
  cells.forEach((cell,index) => {
    const button = document.createElement('button');
    button.type = 'button'; button.innerHTML = original[index];
    button.addEventListener('click', () => {
      if (selected.includes(index)) selected = selected.filter(i => i !== index);
      else selected = selected.length < 2 ? [...selected,index] : [index];
      status.textContent = selected.length === 2 ? `${position(selected[0])} ↔ ${position(selected[1])}，确认后调换。示例不校验教师冲突。` : selected.length === 1 ? `已选${position(selected[0])}，请选择另一节课。` : '选择一节课，再选择另一节课，预览调换。';
      render();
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
  root.querySelector('.demo-controls').hidden = false;
  render();
}
