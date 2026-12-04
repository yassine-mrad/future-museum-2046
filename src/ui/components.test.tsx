// Component tests (React Testing Library): behaviour through roles and accessible names.
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { RuntimeProvider } from '../app/context';
import { createRuntime, type Runtime } from '../app/runtime';
import CapsulesPage from '../pages/CapsulesPage';
import DiscoveryPage from '../pages/DiscoveryPage';
import { EraTag } from './primitives';
import { Timeline } from './Timeline';

const runtimes: Runtime[] = [];
async function withRuntime(ui: React.ReactElement) {
  const rt = await createRuntime(`ui-${Math.random()}`);
  runtimes.push(rt);
  render(<RuntimeProvider value={rt}>{ui}</RuntimeProvider>);
  return rt;
}
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await rt.wipeLocalData();
});

describe('EraTag', () => {
  it('labels documented and imagined content differently', () => {
    render(<><EraTag era="reel" /><EraTag era="futur" long /></>);
    expect(screen.getByText('Documenté')).toBeInTheDocument();
    expect(screen.getByText(/ceci est une fiction/)).toBeInTheDocument();
  });
});

describe('Timeline', () => {
  it('filters by nature and room, and moves between years with the keyboard', async () => {
    const user = userEvent.setup();
    render(<Timeline withFilters initialYear={2015} />);
    const toolbar = screen.getByRole('toolbar', { name: 'La frise 2006–2046' });
    await user.click(screen.getByRole('button', { name: 'Documenté' }));
    expect(within(toolbar).queryByRole('button', { name: /^2033,/ })).toBeNull();
    await user.selectOptions(screen.getByLabelText('Salle'), 'espace');
    const years = within(toolbar).getAllByRole('button').map((b) => b.getAttribute('aria-label')!.slice(0, 4));
    expect(years).toEqual(['2012', '2014', '2015', '2019', '2021', '2022']);
    within(toolbar).getByRole('button', { pressed: true }).focus();
    await user.keyboard('{End}');
    expect(within(toolbar).getByRole('button', { pressed: true })).toHaveAccessibleName(/^2022,/);
    expect(screen.getByRole('link', { name: 'DART dévie un astéroïde' })).toBeInTheDocument();
  });
});

describe('CapsulesPage', () => {
  it('deposits a message, shows it, and lets the visitor react once', async () => {
    const user = userEvent.setup();
    await withRuntime(<CapsulesPage />);
    await user.type(screen.getByLabelText('Votre message'), 'J’espère que chaque océan est protégé.');
    await user.click(screen.getByRole('button', { name: 'Déposer le message' }));
    const list = await screen.findByTestId('capsule-list');
    expect(list).toHaveTextContent('chaque océan est protégé');
    const hope = within(list).getByRole('button', { name: 'Espoir (0)' });
    await user.click(hope);
    expect(await within(list).findByRole('button', { name: 'Espoir (1)' })).toBeDisabled();
  });
});

describe('DiscoveryPage', () => {
  it('marks fiction and records one vote per identity', async () => {
    const user = userEvent.setup();
    await withRuntime(<DiscoveryPage id="premiers-pas-mars" />);
    expect(screen.getByRole('note')).toHaveTextContent('fiction');
    await user.click(screen.getByRole('button', { name: 'Voter pour son impact' }));
    expect(await screen.findByRole('button', { name: 'Votre vote est enregistré' })).toBeDisabled();
    await act(async () => {});
    expect(screen.getByTestId('vote-count')).toHaveTextContent('1 vote de la communauté');
  });
});
