export default function DashboardLoading() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="skeleton h-3 w-28" />
        <div className="skeleton h-7 w-64" />
        <div className="skeleton h-3 w-80" />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="surface-card p-4">
            <div className="skeleton h-2.5 w-16" />
            <div className="skeleton mt-3 h-6 w-20" />
            <div className="skeleton mt-3 h-2.5 w-24" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="skeleton h-60 w-full rounded-2xl" />
          <div className="surface-card space-y-3 p-5">
            <div className="skeleton h-4 w-32" />
            <div className="skeleton h-40 w-full" />
          </div>
        </div>
        <div className="surface-card space-y-3 p-5">
          <div className="skeleton h-4 w-32" />
          <div className="skeleton mx-auto h-36 w-36 rounded-full" />
          <div className="skeleton h-3 w-full" />
          <div className="skeleton h-3 w-4/5" />
          <div className="skeleton h-3 w-2/3" />
        </div>
      </div>
    </div>
  );
}
