import type {
  AuthUser,
  ReportType,
  SiteVisitDetail,
  SiteVisitFilterOptions,
  SiteVisitFormErrors,
  SiteVisitListResponse,
  SiteVisitQueryParams,
  SiteVisitSummary,
  SubmitSiteVisitPayload,
  SubmitSiteVisitResponse,
  UploadPhotosResponse,
} from './types';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || '/api').replace(
  /\/+$/,
  ''
);

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly fieldErrors?: SiteVisitFormErrors;

  constructor(
    statusCode: number,
    message: string,
    fieldErrors?: SiteVisitFormErrors
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.fieldErrors = fieldErrors;
  }
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  try {
    const data = (await res.json()) as {
      error?: string;
      fieldErrors?: SiteVisitFormErrors;
    };
    return new ApiError(
      res.status,
      data.error || 'Request failed. Please try again.',
      data.fieldErrors
    );
  } catch {
    return new ApiError(
      res.status,
      res.status >= 500
        ? 'The server encountered an error. Please try again shortly.'
        : 'Request failed. Please review your entries and try again.'
    );
  }
}

export async function uploadSitePhotos(
  files: File[],
  submissionId: string
): Promise<UploadPhotosResponse> {
  const formData = new FormData();
  formData.append('submissionId', submissionId);
  for (const file of files) {
    formData.append('photos', file, file.name);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/site-visits/upload-photos`, {
      method: 'POST',
      body: formData,
    });
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the server to upload photographs. Check your internet connection and try again.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const data = (await response.json()) as UploadPhotosResponse;
  if (!Array.isArray(data.paths) || data.paths.length !== files.length) {
    throw new ApiError(
      502,
      'Unexpected upload response from the server. Please try again.'
    );
  }

  return data;
}

export async function submitSiteVisit(
  payload: SubmitSiteVisitPayload
): Promise<SubmitSiteVisitResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/site-visits`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the server. Check your internet connection and try again.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const data = (await response.json()) as SubmitSiteVisitResponse;
  if (!data?.id) {
    throw new ApiError(
      502,
      'Submission could not be confirmed by the server. Please try again.'
    );
  }

  return data;
}

export async function getSiteVisitSummary(
  today: string
): Promise<SiteVisitSummary> {
  let response: Response;
  try {
    const params = new URLSearchParams({ today });
    response = await fetch(`${API_BASE_URL}/site-visits/summary?${params}`, {
      method: 'GET',
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the server to load dashboard statistics.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as SiteVisitSummary;
}

export async function getSiteVisitFilterOptions(): Promise<SiteVisitFilterOptions> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/site-visits/filter-options`, {
      method: 'GET',
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'Unable to reach the server to load filter options.');
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as SiteVisitFilterOptions;
}

export async function listSiteVisits(
  options: SiteVisitQueryParams = {}
): Promise<SiteVisitListResponse> {
  const params = new URLSearchParams();
  if (options.search?.trim()) params.set('search', options.search.trim());
  if (options.lead_owner?.trim())
    params.set('lead_owner', options.lead_owner.trim());
  if (options.date_from?.trim())
    params.set('date_from', options.date_from.trim());
  if (options.date_to?.trim()) params.set('date_to', options.date_to.trim());
  if (options.potential) params.set('potential', options.potential);
  if (options.min_rental?.trim())
    params.set('min_rental', options.min_rental.trim());
  if (options.max_rental?.trim())
    params.set('max_rental', options.max_rental.trim());
  if (options.location?.trim()) params.set('location', options.location.trim());
  if (options.sort) params.set('sort', options.sort);
  if (options.limit !== undefined) params.set('limit', String(options.limit));
  if (options.offset !== undefined) params.set('offset', String(options.offset));

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/site-visits?${params}`, {
      method: 'GET',
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'Unable to reach the server to load leads.');
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as SiteVisitListResponse;
}

export async function downloadPdfReport(options: {
  type: ReportType;
  id?: string;
  date_from?: string;
  date_to?: string;
  lead_owner?: string;
  location?: string;
}): Promise<string> {
  const params = new URLSearchParams({ type: options.type });
  if (options.id?.trim()) params.set('id', options.id.trim());
  if (options.date_from?.trim())
    params.set('date_from', options.date_from.trim());
  if (options.date_to?.trim()) params.set('date_to', options.date_to.trim());
  if (options.lead_owner?.trim())
    params.set('lead_owner', options.lead_owner.trim());
  if (options.location?.trim()) params.set('location', options.location.trim());

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/reports/pdf?${params}`, {
      method: 'GET',
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the server to generate the PDF report.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const disposition = response.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/i);
  const filename = match?.[1] || `halt-and-charge-report-${options.type}.pdf`;

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

  return filename;
}

export async function getSiteVisitById(id: string): Promise<SiteVisitDetail> {
  let response: Response;
  try {
    response = await fetch(
      `${API_BASE_URL}/site-visits/${encodeURIComponent(id)}`,
      {
        method: 'GET',
        cache: 'no-store',
      }
    );
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the server to load site visit details.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as SiteVisitDetail;
}

export async function deleteSiteVisit(
  id: string
): Promise<{ id: string; deleted: boolean; message: string }> {
  let response: Response;
  try {
    response = await fetch(
      `${API_BASE_URL}/site-visits/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      }
    );
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the server to delete this lead.'
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as {
    id: string;
    deleted: boolean;
    message: string;
  };
}

export async function loginWithEmailPassword(
  email: string,
  password: string
): Promise<AuthUser> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ email, password }),
    });
  } catch {
    throw new ApiError(0, 'Unable to reach the server to sign in.');
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const data = (await response.json()) as { user: AuthUser };
  return data.user;
}

export async function logoutSession(): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'same-origin',
    });
  } catch {
    // Ignore transient network errors when clearing client state
  }
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/auth/me`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'Unable to reach the server to verify session.');
  }

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const data = (await response.json()) as { user: AuthUser };
  return data.user;
}
