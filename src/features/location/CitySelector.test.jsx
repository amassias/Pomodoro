// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { axe, toHaveNoViolations } from 'jest-axe';
import CitySelector from './CitySelector';
const data = vi.hoisted(() => ({ toggleFavorite:vi.fn(), addCustomLocation:vi.fn().mockReturnValue('custom_new'), settings:{} }));
vi.mock('../../providers/UserDataProvider.jsx',()=>({useUserData:()=>({favoriteCities:[],toggleFavorite:data.toggleFavorite,addCustomLocation:data.addCustomLocation,removeCustomLocation:vi.fn(),settings:data.settings,setSettings:update=>{data.settings=update(data.settings);}})}));
expect.extend(toHaveNoViolations);
afterEach(cleanup);
it('keeps favorites keyboard accessible and validates a custom location', async () => {
  const user=userEvent.setup(), select=vi.fn();
  render(<CitySelector currentCity="tokyo" cities={{tokyo:{name:'Tokyo',category:'Urban Night',id:'abcdefghijk'}}} onSelect={select} />);
  await user.click(screen.getByRole('button',{name:/Studying in Tokyo/}));
  const favorite=await screen.findByRole('button',{name:'Add Tokyo to favorites'});
  favorite.focus(); await user.keyboard(' ');
  expect(data.toggleFavorite).toHaveBeenCalledWith('tokyo');
  expect(select).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button',{name:/Add your own YouTube stream/}));
  const dialog=await screen.findByRole('dialog',{name:'Add Custom Location'});
  expect(await axe(dialog)).toHaveNoViolations();
  await user.type(within(dialog).getByLabelText('Location Name'),'Cafe');
  await user.type(within(dialog).getByLabelText('YouTube URL or Video ID'),'https://youtu.be/abcdefghijk');
  await user.click(within(dialog).getByRole('button',{name:'Add Location'}));
  expect(data.addCustomLocation).toHaveBeenCalledWith('Cafe','abcdefghijk');
  expect(select).toHaveBeenCalledWith('custom_new');
});

it('names, reorders and removes saved atmospheres', async () => {
  data.settings = { atmosphereCollections: [{ id: 'a', name: 'Rainy', city: 'tokyo' }] };
  const user = userEvent.setup();
  const props = { currentCity: 'tokyo', cities: { tokyo: { name: 'Tokyo', category: 'Urban Night', id: 'abcdefghijk' } }, onSelect: vi.fn() };
  const view = render(<CitySelector {...props} />);
  await user.click(screen.getByRole('button', { name: /Studying in Tokyo/ }));
  await user.click(await screen.findByRole('button', { name: 'Save current atmosphere' }));
  await user.type(screen.getByRole('textbox', { name: 'Atmosphere name' }), 'Night{Enter}');
  await vi.waitFor(() => expect(data.settings.atmosphereCollections).toHaveLength(2));
  view.rerender(<CitySelector {...props} />);
  await user.click(screen.getByRole('button', { name: 'Move Night earlier' }));
  expect(data.settings.atmosphereCollections.map(item => item.name)).toEqual(['Night', 'Rainy']);
  view.rerender(<CitySelector {...props} />);
  await user.click(screen.getByRole('button', { name: 'Delete Rainy' }));
  expect(data.settings.atmosphereCollections.map(item => item.name)).toEqual(['Night']);
});

it('searches across categories and returns focus to the launcher after selection', async () => {
  const user = userEvent.setup();
  const select = vi.fn();
  const cities = {
    tokyo: { name: 'Tokyo', category: 'Urban Night', id: 'abcdefghijk' },
    lake: { name: 'Lake Como', category: 'Nature', id: 'abcdefghijl' },
  };
  render(<CitySelector currentCity="tokyo" cities={cities} onSelect={select} />);
  const trigger = screen.getByRole('button', { name: /Studying in Tokyo/ });
  await user.click(trigger);
  const search = screen.getByRole('searchbox');
  await user.type(search, 'unknown');
  expect(screen.getByText(/No matching scenes/)).toBeTruthy();
  await user.clear(search);
  await user.type(search, 'COMO');
  await user.click(screen.getByRole('button', { name: 'Lake Como' }));
  expect(select).toHaveBeenCalledWith('lake');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it('opens scene search with a shortcut and selects a result by keyboard', async () => {
  const user = userEvent.setup();
  const select = vi.fn();
  const cities = {
    lake: { name: 'Lake Como', category: 'Nature', id: 'abcdefghijl' },
    forest: { name: 'Forest', category: 'Nature', id: 'abcdefghijm' },
  };
  render(<CitySelector currentCity="lake" cities={cities} onSelect={select} />);
  await user.keyboard('{Control>}k{/Control}');
  expect(document.activeElement).toBe(screen.getByRole('searchbox'));
  await user.keyboard('nature{ArrowDown}{ArrowRight}{Enter}');
  expect(select).toHaveBeenCalledWith('forest');
  expect(screen.queryByRole('dialog')).toBeNull();
});
