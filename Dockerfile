# 统计后台容器镜像
# 构建上下文 = 仓库根目录（需要 server/ 与 admin/）
FROM node:22-alpine

WORKDIR /app

# 先装依赖，充分利用层缓存
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev --ignore-scripts

# 服务端代码 + 管理后台静态页
COPY server ./server
COPY admin ./admin

# 运行期默认配置（托管平台可用环境变量覆盖，平台注入的 PORT 优先）
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3001 \
    STATIC_ROOT=/app \
    DB_PATH=/data/data.db

# 数据目录：托管平台把持久卷挂载到 /data
RUN mkdir -p /data
VOLUME ["/data"]

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "--experimental-sqlite", "server/server.js"]
