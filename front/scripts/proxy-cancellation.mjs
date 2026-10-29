export function cancelProxyOnDisconnect(proxyReq, req, res) {
    const cancel = () => { if (!res.writableEnded) proxyReq.destroy() }
    res.once('close', cancel)
    proxyReq.once('close', () => res.removeListener('close', cancel))
}
