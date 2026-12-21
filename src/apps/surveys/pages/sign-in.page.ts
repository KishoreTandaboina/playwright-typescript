import { SignInPage } from '@pages/sign-in.page';

/**
 * Surveys sign-in page. The base class finds the fields by label (username or email, password) and the
 * "Sign in" / "Log in" button; override path or any locator here when this app differs.
 */
export class SurveysSignInPage extends SignInPage {
  protected override readonly path: string = '/';
}
