jest.mock('../email/email.service', () => ({
  EmailService: class EmailService {},
}));

import { Test, TestingModule } from '@nestjs/testing';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';

describe('AuthController Google OAuth', () => {
  let controller: AuthController;
  const authService = {
    createGoogleAuthorizationUrl: jest.fn(),
    verifyGoogleOAuthState: jest.fn(),
    authenticateGoogleCode: jest.fn(),
    authenticateGoogleIdToken: jest.fn(),
    refreshSession: jest.fn(),
    logoutRefreshToken: jest.fn(),
    getSessionUserState: jest.fn(),
  };
  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: authService }],
    }).compile();

    controller = module.get(AuthController);
    jest.clearAllMocks();
  });

  it('redirects authorization requests to Google', () => {
    authService.createGoogleAuthorizationUrl.mockReturnValue(
      'https://accounts.google.com/oauth',
    );
    const redirect = jest.fn();

    controller.googleAuthorize(
      {
        redirect_uri: 'exetatest://auth/google/callback',
        state: 'random-client-state-1234567890',
      },
      { redirect } as unknown as Response,
    );

    expect(redirect).toHaveBeenCalledWith('https://accounts.google.com/oauth');
  });

  it('forwards the authorization code and original state to the approved client', () => {
    authService.verifyGoogleOAuthState.mockReturnValue({
      platform: 'web',
      appRedirect: 'https://app.example.com',
      state: 'client-state-1234567890',
      issuedAt: Date.now(),
    });
    const redirect = jest.fn();

    controller.googleOAuthCallback(
      { state: 'signed-state', code: 'google-code' },
      { redirect } as unknown as Response,
    );

    expect(redirect).toHaveBeenCalledWith(
      302,
      'https://app.example.com?code=google-code&state=client-state-1234567890',
    );
  });

  it('forwards OAuth errors and preserves existing app redirect query parameters', () => {
    authService.verifyGoogleOAuthState.mockReturnValue({
      platform: 'web',
      appRedirect: 'http://localhost:8081?from=login',
      state: 'client-state',
      issuedAt: Date.now(),
    });
    const redirect = jest.fn();

    controller.googleOAuthCallback(
      { state: 'signed-state', error: 'access_denied' },
      { redirect } as unknown as Response,
    );

    expect(redirect).toHaveBeenCalledWith(
      302,
      'http://localhost:8081?from=login&error=access_denied&state=client-state',
    );
  });

  it.each(['web', 'mobile'] as const)(
    'returns a Bearer token to %s clients',
    async (platform) => {
      authService.authenticateGoogleCode.mockResolvedValue({
        access_token: 'session-token',
        user: {},
      });
      const request = {
        ip: '127.0.0.1',
        socket: { remoteAddress: '127.0.0.1' },
      } as Request;

      await expect(
        controller.googleToken({ code: 'google-code', platform }, request),
      ).resolves.toEqual({
        access_token: 'session-token',
        token_type: 'Bearer',
      });
      expect(authService.authenticateGoogleCode).toHaveBeenCalledWith(
        'google-code',
        undefined,
        '127.0.0.1',
      );
    },
  );

  it('passes the supplied ID token to direct Google sign-in', async () => {
    authService.authenticateGoogleIdToken.mockResolvedValue({
      user: { id: 'user-id' },
      tokens: { accessToken: 'app-token' },
    });

    await expect(
      controller.googleSignIn({
        idToken: 'google-id-token',
        platform: 'ios',
      }),
    ).resolves.toEqual({
      user: { id: 'user-id' },
      tokens: { accessToken: 'app-token' },
    });
    expect(authService.authenticateGoogleIdToken).toHaveBeenCalledWith(
      'google-id-token',
      'ios',
    );
  });

  it('rotates a refresh token through the auth service', async () => {
    authService.refreshSession.mockResolvedValue({
      tokens: { accessToken: 'new-access-token' },
    });

    await expect(
      controller.refresh({ refreshToken: 'old-refresh-token' }),
    ).resolves.toEqual({
      tokens: { accessToken: 'new-access-token' },
    });
    expect(authService.refreshSession).toHaveBeenCalledWith(
      'old-refresh-token',
    );
  });

  it('restores session details and expiry from the authenticated request', async () => {
    authService.getSessionUserState.mockResolvedValue({
      id: 'user-id',
      email: 'student@example.com',
    });

    await expect(
      controller.session({
        user: { id: 'user-id', exp: 1_800_000_000 },
      } as Request & { user: { id: string; exp?: number } }),
    ).resolves.toEqual({
      id: 'user-id',
      email: 'student@example.com',
      exp: 1_800_000_000,
    });
  });

  it('revokes the submitted refresh token when logging out', async () => {
    authService.logoutRefreshToken.mockResolvedValue({ success: true });

    await controller.logout({ refreshToken: 'app-refresh-token' });

    expect(authService.logoutRefreshToken).toHaveBeenCalledWith(
      'app-refresh-token',
    );
  });
});
