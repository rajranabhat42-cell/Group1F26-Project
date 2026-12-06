
import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Alert, Text } from 'react-native';

import SharingSettingsScreen from '../src/screens/SharingSettingsScreen';
import {
  getSharingSettings,
  grantSharingConsent,
  revokeSharingConsent,
} from '../src/services/ConsentService';

jest.mock('../src/services/ConsentService', () => ({
  getSharingSettings: jest.fn(),
  grantSharingConsent: jest.fn(),
  revokeSharingConsent: jest.fn(),
}));

const mockLoad = getSharingSettings as jest.Mock;
const mockGrant = grantSharingConsent as jest.Mock;
const mockRevoke = revokeSharingConsent as jest.Mock;

const COMPANY_ID = 'company-123';

const companies = [
  {
    id: COMPANY_ID,
    company_name: 'Demo Insurance',
  },
];

const activeConsent = {
  id: 'consent-123',
  driver_id: 'driver-123',
  company_id: COMPANY_ID,
  status: 'active',
  scope: 'scores_and_trips',
  granted_at: '2026-12-02T12:00:00Z',
  revoked_at: null,
};

type Renderer = ReactTestRenderer.ReactTestRenderer;

let alertSpy: jest.SpyInstance;

async function renderScreen(): Promise<Renderer> {
  let renderer!: Renderer;

  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <SharingSettingsScreen onBack={jest.fn()} />,
    );
  });

  return renderer;
}

async function press(
  renderer: Renderer,
  testID: string,
) {
  await ReactTestRenderer.act(async () => {
    renderer.root.findByProps({ testID }).props.onPress();
  });
}

function containsText(
  renderer: Renderer,
  value: string,
): boolean {
  return renderer.root.findAllByType(Text).some(
    node => node.props.children === value,
  );
}

function dialogButton(label: string) {
  const calls = alertSpy.mock.calls;
  const buttons = (calls[calls.length - 1]?.[2] ?? []) as Array<{
    text?: string;
    onPress?: () => void;
  }>;

  const button = buttons.find(item => item.text === label);

  expect(button).toBeDefined();
  return button!;
}

describe('SharingSettingsScreen - US11', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    alertSpy = jest
      .spyOn(Alert, 'alert')
      .mockImplementation(() => {});

    mockLoad.mockResolvedValue({
      companies,
      consents: [],
    });
  });

  afterEach(() => {
    alertSpy.mockRestore();
  });

  test('cancelling a grant preserves disabled consent', async () => {
    const renderer = await renderScreen();

    await press(renderer, `insurer-${COMPANY_ID}`);

    expect(containsText(renderer, 'Sharing Disabled'))
      .toBe(true);

    await press(renderer, 'change-consent-button');

    expect(alertSpy).toHaveBeenCalled();

    // Driver cancels the confirmation dialog.
    await ReactTestRenderer.act(async () => {
      dialogButton('Cancel').onPress?.();
    });

    expect(mockGrant).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();

    expect(containsText(renderer, 'Sharing Disabled'))
      .toBe(true);
  });

  test('failed grant displays error and retains disabled status', async () => {
    mockGrant.mockRejectedValueOnce(
      new Error('Network unavailable'),
    );

    const renderer = await renderScreen();

    await press(renderer, `insurer-${COMPANY_ID}`);
    await press(renderer, 'change-consent-button');

    await ReactTestRenderer.act(async () => {
      dialogButton('Grant').onPress?.();
    });

    expect(mockGrant).toHaveBeenCalledWith(COMPANY_ID);

    expect(containsText(renderer, 'Sharing Disabled'))
      .toBe(true);

    expect(
      containsText(
        renderer,
        'Unable to update consent. Your current permission ' +
          'has not been changed on this screen. Please refresh to verify.',
      ),
    ).toBe(true);
  });

  test('failed revocation retains active consent on screen', async () => {
    mockLoad.mockResolvedValue({
      companies,
      consents: [activeConsent],
    });

    mockRevoke.mockRejectedValueOnce(
      new Error('Permission denied'),
    );

    const renderer = await renderScreen();

    await press(renderer, `insurer-${COMPANY_ID}`);

    expect(containsText(renderer, 'Active Consent'))
      .toBe(true);

    await press(renderer, 'change-consent-button');

    await ReactTestRenderer.act(async () => {
      dialogButton('Revoke').onPress?.();
    });

    expect(mockRevoke).toHaveBeenCalledWith(COMPANY_ID);

    expect(containsText(renderer, 'Active Consent'))
      .toBe(true);

    expect(
      containsText(
        renderer,
        'Unable to update consent. Your current permission ' +
          'has not been changed on this screen. Please refresh to verify.',
      ),
    ).toBe(true);
  });

  test('loading failure displays an error message', async () => {
    mockLoad.mockRejectedValueOnce(
      new Error('Connection failed'),
    );

    const renderer = await renderScreen();

    expect(
      containsText(
        renderer,
        'Unable to load sharing settings. Please try again.',
      ),
    ).toBe(true);

    expect(containsText(renderer, 'Retry / Refresh'))
      .toBe(true);
  });
});
