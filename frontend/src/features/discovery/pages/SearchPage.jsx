import { Alert, Button, Card, EmptyState, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { mapsEnabled } from '../../../lib/googleMaps.js';
import { useMyProfile } from '../../profile/hooks/useMyProfile.js';
import { useSearchProvidersQuery } from '../api.js';
import ProviderCard from '../components/ProviderCard.jsx';
import ResultsMap from '../components/ResultsMap.jsx';
import SearchFilters from '../components/SearchFilters.jsx';
import { useSearchFilters } from '../hooks/useSearchFilters.js';

/** Find carers near the seeker's address (plan T3.2). The URL holds every filter. */
export default function SearchPage() {
  const { profile } = useMyProfile();
  const home = profile?.latitude != null ? { lat: profile.latitude, lng: profile.longitude } : null;
  const search = useSearchFilters(home);
  const { data, isFetching, isError, error, refetch } = useSearchProvidersQuery(search.apiParams, {
    skip: !search.apiParams,
  });

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-blue-950">Find care</h1>
          <p className="text-slate-600">
            Verified carers who travel to {profile?.city ?? 'your area'}.
          </p>
        </div>
        {mapsEnabled() && (
          <div className="flex gap-2" role="group" aria-label="View">
            {['list', 'map'].map((view) => (
              <Button
                key={view}
                size="sm"
                variant={search.view === view ? 'primary' : 'secondary'}
                onClick={() => search.update({ view: view === 'list' ? null : 'map' })}
              >
                {view === 'list' ? 'List' : 'Map'}
              </Button>
            ))}
          </div>
        )}
      </header>

      <Card>
        <SearchFilters values={search.values} onApply={search.applyFilters} />
      </Card>

      {!search.center ? (
        <EmptyState title="Add your address first">
          We search around the address in your profile. Add it to see carers near you.
        </EmptyState>
      ) : isFetching && !data ? (
        <Spinner className="m-auto text-blue-900" label="Searching" />
      ) : isError ? (
        <Alert tone="error" title="The search failed">
          {errorMessage(error)}{' '}
          <button type="button" className="font-semibold underline" onClick={refetch}>
            Try again
          </button>
        </Alert>
      ) : !data?.items.length ? (
        <EmptyState title="No carers found">Try a larger distance or fewer filters.</EmptyState>
      ) : (
        <section aria-label="Results" aria-busy={isFetching} className="flex flex-col gap-4">
          <p className="text-sm text-slate-600">
            {data.meta.total} carer{data.meta.total === 1 ? '' : 's'} within {data.meta.radiusKm} km
          </p>
          {search.view === 'map' && mapsEnabled() ? (
            <ResultsMap
              center={search.center}
              radiusKm={data.meta.radiusKm}
              providers={data.items}
            />
          ) : (
            data.items.map((provider) => <ProviderCard key={provider.id} provider={provider} />)
          )}
          <nav className="flex items-center justify-between" aria-label="Pages">
            <Button
              variant="ghost"
              size="sm"
              disabled={search.page <= 1}
              onClick={() => search.update({ page: search.page - 1 })}
            >
              Previous
            </Button>
            <span className="text-sm text-slate-600">
              Page {data.meta.page} of {data.meta.totalPages}
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={!data.meta.hasMore}
              onClick={() => search.update({ page: search.page + 1 })}
            >
              Next
            </Button>
          </nav>
        </section>
      )}
    </div>
  );
}
