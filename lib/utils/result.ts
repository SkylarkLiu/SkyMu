export type AppError = {
  code: string;
  message: string;
};

export type AppResult<T> =
  | {
      ok: true;
      data: T;
    }
  | {
      ok: false;
      error: AppError;
    };
