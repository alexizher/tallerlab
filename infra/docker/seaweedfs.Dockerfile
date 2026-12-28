# SeaweedFS para el CI, armado desde el binario publicado en GitHub. El CI no puede bajar
# docker.io/chrislusf/seaweedfs (Docker Hub responde 401 y 429 a los runners hospedados).
FROM public.ecr.aws/docker/library/alpine:3.22
ARG VERSION=4.51
# Al cambiar la versión hay que cambiar también este resumen.
ARG SHA256=c03be37416a8ee672c77766e20b22a4e1430744c3af2668599a4b6eeaec14cee
RUN set -eu; \
    wget -qO /tmp/weed.tar.gz \
      "https://github.com/seaweedfs/seaweedfs/releases/download/${VERSION}/linux_amd64.tar.gz"; \
    echo "${SHA256}  /tmp/weed.tar.gz" | sha256sum -c -; \
    tar -xzf /tmp/weed.tar.gz -C /usr/bin weed; \
    rm /tmp/weed.tar.gz
ENTRYPOINT ["weed"]
