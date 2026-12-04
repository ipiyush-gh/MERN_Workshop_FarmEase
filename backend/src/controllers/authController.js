import { env } from '../config/env.js';
import { CSRF_COOKIE_NAME, SESSION_COOKIE_NAME } from '../constants/enums.js';
import { authService } from '../services/authService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generateRandomToken } from '../utils/crypto.js';
import { sendSuccess } from '../utils/response.js';

function setSessionCookies(res, rawSessionToken, csrfToken) {
  const maxAgeMs = env.sessionTtlHours * 60 * 60 * 1000;
  res.cookie(SESSION_COOKIE_NAME, rawSessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProduction,
    maxAge: maxAgeMs,
    path: '/',
  });
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure: env.isProduction,
    maxAge: maxAgeMs,
    path: '/',
  });
}

export const authController = {
  getCsrf: asyncHandler(async (req, res) => {
    const token = req.auth?.csrfToken || generateRandomToken(24);
    res.cookie(CSRF_COOKIE_NAME, token, {
      httpOnly: false,
      sameSite: 'lax',
      secure: env.isProduction,
      path: '/',
    });
    return sendSuccess(res, 200, { csrfToken: token });
  }),

  register: asyncHandler(async (req, res) => {
    const result = await authService.registerFarmer({
      ...req.validated,
      requestId: req.requestId,
    });
    return sendSuccess(res, 201, result);
  }),

  resendOtp: asyncHandler(async (req, res) => {
    const result = await authService.resendFarmerOtp({
      ...req.validated,
      requestId: req.requestId,
    });
    return sendSuccess(res, 200, result);
  }),

  verifyOtp: asyncHandler(async (req, res) => {
    const { user, rawSessionToken, csrfToken } = await authService.verifyFarmerOtp({
      ...req.validated,
      requestId: req.requestId,
    });
    setSessionCookies(res, rawSessionToken, csrfToken);
    return sendSuccess(res, 200, { user, csrfToken });
  }),

  login: asyncHandler(async (req, res) => {
    const { user, rawSessionToken, csrfToken } = await authService.login({
      ...req.validated,
      requestId: req.requestId,
    });
    setSessionCookies(res, rawSessionToken, csrfToken);
    return sendSuccess(res, 200, { user, csrfToken });
  }),

  logout: asyncHandler(async (req, res) => {
    await authService.logout({ auth: req.auth, requestId: req.requestId });
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
    return sendSuccess(res, 200, { signedOut: true });
  }),

  me: asyncHandler(async (req, res) => {
    return sendSuccess(res, 200, {
      user: req.auth.user,
      csrfToken: req.auth.csrfToken,
    });
  }),

  provisionStaff: asyncHandler(async (req, res) => {
    const user = await authService.provisionStaff({
      ...req.validated,
      requestId: req.requestId,
    });
    return sendSuccess(res, 201, { user });
  }),
};
