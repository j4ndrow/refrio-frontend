import { Injectable, Injector } from '@angular/core';
import {
  HttpRequest,
  HttpHandler,
  HttpEvent,
  HttpInterceptor,
} from '@angular/common/http';
import { Observable, catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { IamStore } from '../application/iam.store';

/**
 * IamInterceptor — attaches the JWT Bearer token to every outgoing HTTP request.
 * Skips authentication endpoints to avoid token loops.
 */
@Injectable()
export class IamInterceptor implements HttpInterceptor {
  constructor(private injector: Injector) {}
  intercept(
    req: HttpRequest<unknown>,
    next: HttpHandler
  ): Observable<HttpEvent<unknown>> {
    const token = localStorage.getItem('refrio_token');
    const isApi = req.url === environment.serverBasePath || req.url.startsWith(environment.serverBasePath + '/');
    const relative = req.url.slice(environment.serverBasePath.length).split('?')[0];
    const isAuthEndpoint = req.method==='POST' && ['/session','/users','/password-reset/request','/password-reset/confirm'].includes(relative);

    if (isApi && token && !isAuthEndpoint) {
      const authReq = req.clone({
        setHeaders: { Authorization: `Bearer ${token}` },
      });
      return next.handle(authReq).pipe(catchError(err=>{if(err.status===401&&localStorage.getItem('refrio_token')===token){const iam=this.injector.get(IamStore);iam.signOut();iam.error.set('Tu sesión terminó. Inicia sesión nuevamente.');}return throwError(()=>err);}));
    }

    return next.handle(req);
  }
}
