# Карта звёздного неба — сборка и проверки.
#
#   make          собрать dist/skymap.html (с комментариями, для разбора)
#   make release  собрать поставку: тот же код без комментариев
#   make check    собрать и прогнать все стенды (UNIT)
#   make mobile-check  настоящий браузер, мобильный экран, касания (BROWSER)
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

# Поставка: тот же код, но без комментариев разработки. В дереве они
# остаются целиком — это история решений; человеку на телефоне они не
# нужны и стоят треть файла. Стенды обязаны проходить и здесь: очистка
# не имеет права менять поведение.
release:
	$(PY) build.py release
	@fail=0; for t in tests/*.mjs; do \
	  printf '%-18s ' "$$t"; \
	  if node "$$t" >/dev/null 2>&1; then echo ok; else echo FAIL; fail=1; fi; \
	done; \
	echo; [ $$fail = 0 ] && echo "поставка собрана, стенды прошли" || { echo "есть провалы"; exit 1; }

check: $(OUT)
	@fail=0; for t in tests/*.mjs; do \
	  printf '%-18s ' "$$t"; \
	  if node "$$t" >/dev/null 2>&1; then echo ok; else echo FAIL; fail=1; fi; \
	done; \
	echo; [ $$fail = 0 ] && echo "все стенды прошли" || { echo "есть провалы"; exit 1; }

# MOBILE-CHECK-0. Стенды поднимают карту в поддельном документе, который
# отдаёт элемент на любой getElementById: пропажу разметки и наезды в
# раскладке им не поймать. Здесь настоящий Chromium с мобильным экраном и
# касаниями. Браузер берётся по лесенке: $CHROME → системный → dev-fallback
# из npm; ничего нет — честный отказ. Карта остаётся без зависимостей:
# npm живёт только в tools/mobile-check.
mobile-check: $(OUT)
	@cd tools/mobile-check && { [ -d node_modules ] || npm ci --no-audit --no-fund; } && node check.mjs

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

.PHONY: all release check mobile-check data verify-data dist clean
