import { categories } from '../data';
import { useI18n } from '../i18n';

interface SidebarProps {
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
  counts: Record<string, number>;
  total: number;
}

export function Sidebar({ selectedCategory, onSelectCategory, counts, total }: SidebarProps) {
  const cats = categories.filter(c => c.type === 'category');
  const packs = categories.filter(c => c.type === 'pack');
  const { t } = useI18n();
  const label = (name: string) => t.categoryNames[name as keyof typeof t.categoryNames] || name;

  const Item = ({ value, text, count }: { value: string | null; text: string; count: number }) => {
    const active = selectedCategory === value;
    return (
      <li>
        <button
          onClick={() => onSelectCategory(value)}
          className={`w-full text-left px-4 py-2.5 text-sm rounded-lg flex items-center justify-between transition-colors ${
            active ? 'bg-brand-soft text-brand-dark font-semibold' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
          }`}
        >
          <span>{text}</span>
          <span className={`text-xs ${active ? 'text-brand' : 'text-gray-400'}`}>{count}</span>
        </button>
      </li>
    );
  };

  return (
    <aside className="hidden md:flex w-[240px] lg:w-[264px] border-r border-gray-200 flex-col shrink-0 bg-white">
      <div className="px-6 pt-7 pb-4">
        <h2 className="text-[11px] uppercase tracking-[0.2em] text-brand font-bold">{t.sidebar.catalogTitle}</h2>
        <p className="text-base font-semibold text-gray-900 mt-1">{t.sidebar.catalogSub}</p>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-hide px-3 pb-6 space-y-6">
        <div>
          <div className="px-4 py-2 text-[11px] font-bold text-gray-400 tracking-widest uppercase">{t.sidebar.categories}</div>
          <ul className="space-y-0.5">
            <Item value={null} text={t.categoryNames['All Products']} count={total} />
            {cats.map(c => <Item key={c.name} value={c.name} text={label(c.name)} count={counts[c.name] ?? 0} />)}
          </ul>
        </div>
        <div>
          <div className="px-4 py-2 text-[11px] font-bold text-gray-400 tracking-widest uppercase">{t.sidebar.productsAndPacks}</div>
          <ul className="space-y-0.5">
            {packs.map(p => <Item key={p.name} value={p.name} text={label(p.name)} count={counts[p.name] ?? 0} />)}
          </ul>
        </div>
      </div>
    </aside>
  );
}
