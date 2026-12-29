import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { Window } from 'happy-dom';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const win = new Window();
for (const name of ['window', 'document', 'navigator', 'localStorage', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  const value = win[name];
  Object.defineProperty(globalThis, name, {
    configurable: true,
    value: typeof value === 'function' ? value.bind(win) : value,
  });
}

const React = require('react');
const { createRoot } = require('react-dom/client');
const { flushSync } = require('react-dom');
const h = React.createElement;
const cities = [{ id: 64, name: 'Floresta' }, { id: 65, name: 'Carnaubeira' }, { id: 66, name: 'Cidade sem bairros' }];
const rows = [
  { id: 'f-centro', name: 'Centro', city_id: 64 },
  { id: 'f-outro', name: 'Bairro de Floresta', city_id: 64 },
  { id: 'c-outro', name: 'Bairro de Carnaubeira', city_id: 65 },
];
const inserted = [];
const queries = [];
const supabase = {
  from(table) {
    assert.equal(table, 'bairros');
    return {
      select() { return this; },
      eq(column, cityId) {
        assert.equal(column, 'city_id');
        queries.push(cityId);
        return this;
      },
      order() {
        return Promise.resolve({ data: rows.filter((row) => row.city_id === queries.at(-1)) });
      },
      insert(row) {
        inserted.push(row);
        return this;
      },
      single() {
        return Promise.resolve({ data: { ...inserted.at(-1), id: 'c-centro' } });
      },
    };
  },
};
const noOp = () => null;
const wrapper = ({ children }) => h('div', null, children);
const mocks = {
  '@/lib/customSupabaseClient': { supabase },
  '@/contexts/CityContext': { useCity: () => ({ cities, loadingCities: false }) },
  '@/hooks/useCityIdFromLocation': { useCityIdFromLocation: () => ({ resolveCityIdFromLocation: noOp }) },
  '@/components/LocationPickerMap': { default: noOp, __esModule: true },
  '@/components/ui/input': { Input: React.forwardRef((props, ref) => h('input', { ...props, ref })) },
  '@/components/ui/button': { Button: React.forwardRef(({ children, type, onClick, disabled }, ref) => h('button', { type, onClick, disabled, ref }, children)) },
  '@/components/ui/combobox': {
    Combobox: ({ placeholder, searchPlaceholder, options, value, disabled, onChange }) => h('select', {
      'aria-label': searchPlaceholder,
      value: value ?? '',
      disabled,
      onChange: (event) => onChange(options.find((option) => String(option.value) === event.target.value)?.value),
    }, [
      h('option', { key: 'placeholder', value: '' }, placeholder),
      ...options.map((option) => h('option', { key: option.value, value: option.value }, option.label)),
    ]),
  },
};
const source = readFileSync(new URL('../pages/admin/ManageWorksPage.jsx', import.meta.url), 'utf8');
const code = ts.transpileModule(source, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
const module = { exports: {} };
new Function('require', 'module', 'exports', code)((name) => {
  if (name in mocks) return mocks[name];
  if (name.startsWith('@/') || ['lucide-react', 'react-helmet', 'framer-motion', 'react-router-dom'].includes(name)) {
    return new Proxy({}, { get: () => wrapper });
  }
  return require(name);
}, module, module.exports);

const { WorkEditModal } = module.exports;
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
function select(field, value) {
  flushSync(() => {
    field.value = value;
    field.dispatchEvent(new win.Event('change', { bubbles: true }));
  });
}

test('cadastro filtra bairros pela cidade e usa a mesma cidade ao criar e salvar', async () => {
  const work = {};
  const saved = [];
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  localStorage.setItem('work_draft_new', JSON.stringify({
    title: 'Obra de teste',
    work_category_id: 'cat',
    bairro_id: 'f-centro',
  }));
  try {
    flushSync(() => root.render(h(WorkEditModal, {
      work,
      onSave: (payload) => saved.push(payload),
      canSelectCity: true,
      workOptions: { categories: [{ id: 'cat', name: 'Categoria' }], areas: [], contractors: [], bairros: rows },
    })));
    await settle();
    const city = container.querySelector('[aria-label="Buscar cidade..."]');
    const bairro = container.querySelector('[aria-label="Buscar bairro..."]');
    const createWork = [...container.querySelectorAll('button')].filter((button) => button.textContent.trim() === 'Criar Obra').at(-1);
    const bairroIds = () => [...bairro.options].map((option) => option.value).filter(Boolean);
    assert.equal(bairro.disabled, true);
    assert.deepEqual(queries, []);

    select(city, '64');
    await settle();
    assert.deepEqual(bairroIds(), ['f-centro', 'f-outro']);
    select(bairro, 'f-centro');
    assert.equal(createWork.disabled, false);

    select(city, '66');
    await settle();
    assert.deepEqual(bairroIds(), []);
    assert.equal(createWork.disabled, true);

    select(city, '65');
    await settle();
    assert.deepEqual(bairroIds(), ['c-outro']);
    assert.equal(bairro.value, '');
    assert.equal(createWork.disabled, true);

    const input = container.querySelector('input[placeholder="Ou digite um bairro novo..."]');
    const setValue = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set;
    flushSync(() => {
      setValue.call(input, 'Centro');
      input.dispatchEvent(new win.Event('input', { bubbles: true }));
    });
    const createBairro = [...container.querySelectorAll('button')].find((button) => button.textContent === 'Criar');
    flushSync(() => createBairro.click());
    await settle();
    assert.deepEqual(inserted, [{ name: 'Centro', city_id: 65 }]);
    assert.equal(bairro.value, 'c-centro');
    assert.equal(createWork.disabled, false);
    flushSync(() => createWork.click());
    assert.equal(saved[0]?.city_id, 65);
    assert.equal(saved[0]?.bairro_id, 'c-centro');
  } finally {
    flushSync(() => root.unmount());
    localStorage.clear();
    container.remove();
  }
});
