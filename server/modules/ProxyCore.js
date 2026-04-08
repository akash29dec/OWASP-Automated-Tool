import httpMitmProxy from 'http-mitm-proxy';
import { Buffer } from 'node:buffer';
const Proxy = httpMitmProxy.Proxy || httpMitmProxy;

export default class ProxyCore {
  static io = null;
  static isIntercepting = false;
  static proxyInstance = null;
  static pendingRequests = new Map(); // id -> callback logic

  static init(socketIoInstance) {
    this.io = socketIoInstance;
    this.proxyInstance = new Proxy();

    this.proxyInstance.onError(function (ctx, err, errorKind) {
      console.error(`Proxy Error [${errorKind}]:`, err);
    });

    this.proxyInstance.onRequest((ctx, callback) => {
      const reqId = Math.random().toString(36).substring(7);
      ctx.proxyToServerRequestOptions = ctx.proxyToServerRequestOptions || {};
      ctx.proxyToServerRequestOptions.rejectUnauthorized = false;
      
      const reqData = {
        id: reqId,
        url: ctx.clientToProxyRequest.url,
        method: ctx.clientToProxyRequest.method,
        headers: ctx.clientToProxyRequest.headers,
        host: ctx.clientToProxyRequest.headers.host,
        timestamp: Date.now()
      };

      if (!this.isIntercepting) {
        this.io.emit('history_item', { ...reqData, type: 'request' });
        return callback();
      }
      // Queue immediately in intercept mode so UI can display and control traffic reliably.
      this.io.emit('history_item', { ...reqData, type: 'request' });
      this.pendingRequests.set(reqId, { ctx, callback, requestEndCallback: null });
      this.io.emit('intercepted_request', reqData);
    });

    this.proxyInstance.onResponse((ctx, callback) => {
      let responseBodyChunks = [];
      ctx.onResponseData((ctx, chunk, responseDataCallback) => {
        responseBodyChunks.push(chunk);
        return responseDataCallback(null, chunk);
      });

      ctx.onResponseEnd((ctx, responseEndCallback) => {
        this.io.emit('history_item', {
          host: ctx.clientToProxyRequest.headers.host,
          url: ctx.clientToProxyRequest.url,
          method: ctx.clientToProxyRequest.method,
          status: ctx.serverToProxyResponse.statusCode,
          headers: ctx.serverToProxyResponse.headers,
          body: Buffer.concat(responseBodyChunks).toString(),
          type: 'response',
          timestamp: Date.now()
        });
        responseEndCallback();
      });

      return callback();
    });

    this.proxyInstance.listen({ host: '127.0.0.1', port: 8080, silent: false }, (err) => {
      if (err) {
         console.error('Failed to start proxy:', err);
      } else {
         console.log('MITM Proxy Server listening on 127.0.0.1:8080');
      }
    });

    this.io.on('connection', (socket) => {
      console.log('Frontend connected to Proxy WebSocket');
      socket.emit('proxy_status', { isIntercepting: this.isIntercepting, port: 8080 });
    });
  }

  static setIntercept(state) {
    this.isIntercepting = state;
    this.io.emit('proxy_status', { isIntercepting: this.isIntercepting, port: 8080 });
    
    // If turning off intercept, flush all pending requests holding the connection open
    if (!state) {
      this.pendingRequests.forEach((req) => {
         if (typeof req.requestEndCallback === 'function') req.requestEndCallback();
         req.callback();
      });
      this.pendingRequests.clear();
    }
  }

  static handleInterceptAction(id, action, modifiedHeaders, modifiedBody) {
    const reqInfo = this.pendingRequests.get(id);
    if (!reqInfo) return;
    void modifiedBody;

    if (action === 'drop') {
      // Intentionally close connection or destroy socket to drop
      reqInfo.ctx.clientToProxyRequest.socket.destroy();
      this.pendingRequests.delete(id);
      return;
    }

    if (action === 'forward') {
      // Overwrite headers if modified
      if (modifiedHeaders) {
        reqInfo.ctx.proxyToServerRequestOptions.headers = modifiedHeaders;
      }
      
      // Usually, to modify body in http-mitm-proxy transparently requires writing directly to proxyToServerRequest.
      // This basic setup assumes unmodified bodies or requires advanced stream manipulation natively in the library.
      
      if (typeof reqInfo.requestEndCallback === 'function') reqInfo.requestEndCallback();
      reqInfo.callback(); // Trigger the actual proxy request
      this.pendingRequests.delete(id);
    }
  }
}
