import { copy } from '../lib/presentation';
import type { PublicModel, StoreOption } from '../lib/types';

interface ReportFiltersProps {
  model: PublicModel;
  rangeId: string;
  storeFilter: string;
  storeOptions: StoreOption[];
  categoryFilter: string;
  onRangeChange: (rangeId: string) => void;
  onStoreFilterChange: (storeId: string) => void;
  onCategoryFilterChange: (category: string) => void;
}

export function ReportFilters({
  model,
  rangeId,
  storeFilter,
  storeOptions,
  categoryFilter,
  onRangeChange,
  onStoreFilterChange,
  onCategoryFilterChange,
}: ReportFiltersProps) {
  const selectedRange =
    model.filters.ranges.find((range) => range.id === rangeId) ??
    model.filters.ranges.find((range) => range.id === model.filters.defaultRangeId) ??
    model.filters.ranges[0];
  return (
    <section className="filter-toolbar" aria-label={copy(model, 'reportScope')}>
      <div className="filter-toolbar-heading">
        <span>{copy(model, 'filterResults')}</span>
        <strong>{copy(model, 'reportingPeriod')}</strong>
      </div>
      <label className="filter-control">
        <span>{copy(model, 'reportingPeriod')}</span>
        <select value={selectedRange?.id ?? ''} onChange={(event) => onRangeChange(event.target.value)}>
          {model.filters.ranges.map((range) => (
            <option key={range.id} value={range.id}>
              {range.label}
            </option>
          ))}
        </select>
      </label>
      <label className="filter-control">
        <span>{copy(model, 'storeFilter')}</span>
        <select value={storeFilter} onChange={(event) => onStoreFilterChange(event.target.value)}>
          <option value="">{copy(model, 'allStores')}</option>
          {storeOptions.map((store) => (
            <option key={store.id} value={store.id}>
              {store.name}
            </option>
          ))}
        </select>
      </label>
      <label className="filter-control">
        <span>{copy(model, 'categoryFilter')}</span>
        <select value={categoryFilter} onChange={(event) => onCategoryFilterChange(event.target.value)}>
          <option value="">{copy(model, 'allCategories')}</option>
          {model.filters.categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
