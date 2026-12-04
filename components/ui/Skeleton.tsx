'use client'

export function HomeSkeleton() {
  return (
    <div className="skeleton-home" aria-hidden="true">
      <div className="sk-block" style={{ height: 154, borderRadius: 24, marginBottom: 20 }} />
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <div className="sk-block" style={{ flex: 1, height: 14, borderRadius: 8 }} />
        <div className="sk-block" style={{ width: 80, height: 14, borderRadius: 8 }} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
        <div className="sk-block" style={{ height: 88, borderRadius: 18 }} />
        <div className="sk-block" style={{ height: 88, borderRadius: 18 }} />
      </div>
      <div className="sk-block" style={{ height: 160, borderRadius: 20, marginBottom: 14 }} />
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <div className="sk-block" style={{ flex: 1, height: 14, borderRadius: 8 }} />
        <div className="sk-block" style={{ width: 60, height: 14, borderRadius: 8 }} />
      </div>
      <div style={{ display: 'flex', gap: 10, overflowX: 'hidden' }}>
        {[1, 2, 3].map((i) => (
          <div key={i} className="sk-block" style={{ minWidth: 140, height: 190, borderRadius: 18, flexShrink: 0 }} />
        ))}
      </div>
    </div>
  )
}
