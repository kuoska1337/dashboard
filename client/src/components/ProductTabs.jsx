export default function ProductTabs({ products, selectedProduct, productData, onSelect }) {
  return (
    <div className="product-tabs">
      {products.map(p => {
        const d = productData[p.name];
        const sigCount = d ? d.signals.length : 0;
        return (
          <button
            key={p.name}
            className={`product-tab${selectedProduct === p.name ? ' active' : ''}`}
            onClick={() => onSelect(p.name)}
          >
            {p.name}
            <span className="count">
              {p.platforms.length} площ.{sigCount ? ` · ${sigCount} сигн.` : ''}
            </span>
          </button>
        );
      })}
    </div>
  );
}
