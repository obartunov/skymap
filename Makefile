# Карта звёздного неба — сборка и проверки.
#
#   make          собрать dist/skymap.html
#   make check    собрать и прогнать все стенды
#   make data     пересобрать каталоги из исходников skyc (нужен /astrodata)
#   make dist     тарбол для раздачи
#   make clean

PY  ?= python3
OUT  = dist/skymap.html
VER  = 0.3

all: $(OUT)

$(OUT): src/index.html src/style.css src/banner.txt \
        $(wildcard data/*.js) $(wildcard lib/*.js) $(wildcard app/*.js) build.py
	$(PY) build.py

check: $(OUT)
	@fail=0; for t in tests/*.mjs; do \
	  printf '%-18s ' "$$t"; \
	  if node "$$t" >/dev/null 2>&1; then echo ok; else echo FAIL; fail=1; fi; \
	done; \
	echo; [ $$fail = 0 ] && echo "все стенды прошли" || { echo "есть провалы"; exit 1; }

# Пересборка каталогов из дерева skyc. Требует распакованных исходников и
# /astrodata; обычные правки кода этого не требуют.
data:
	cd tools && $(PY) extract.py

verify-data:
	cd tools && for f in *_check.py; do echo "== $$f"; $(PY) $$f || exit 1; done

dist: check
	@rm -rf .pkg && mkdir -p .pkg/skymap-$(VER)
	@cp -r src lib app data tools tests build.py Makefile README.md HANDOFF.md .pkg/skymap-$(VER)/
	@mkdir -p .pkg/skymap-$(VER)/dist && cp $(OUT) .pkg/skymap-$(VER)/dist/
	@tar czf skymap-$(VER).tar.gz -C .pkg skymap-$(VER)
	@rm -rf .pkg
	@echo "skymap-$(VER).tar.gz"

clean:
	rm -rf dist .pkg

.PHONY: all check data verify-data dist clean
