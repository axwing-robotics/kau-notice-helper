/* 첫 주소(/)로 들어오면 대화 화면(chat/)으로 넘긴다. 주소 뒤의 ?값과 #값은 그대로 가져간다. 이 파일은 이 일 하나만 한다. */
location.replace('chat/' + location.search + location.hash);
