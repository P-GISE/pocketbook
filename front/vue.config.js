const { defineConfig } = require('@vue/cli-service')
module.exports = defineConfig({
  transpileDependencies: true,
  devServer:{
    port: 8080,
    proxy:{
      "/api":{
        target: "http://localhost:3000",
        changeOrigin: true,
        onProxyReq(proxyReq, req, res) {
          // A completed upload no longer emits req.aborted when the user leaves.
          const cancel = () => { if (!res.writableEnded) proxyReq.destroy() }
          res.once('close', cancel)
          proxyReq.once('close', () => res.removeListener('close', cancel))
        }
      }
    }
  },

  pluginOptions: {
    vuetify: {
			// https://github.com/vuetifyjs/vuetify-loader/tree/next/packages/vuetify-loader
		}
  }
})
