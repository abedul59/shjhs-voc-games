package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
)

// Question 的欄位名稱與網站 custom_notes.quiz_questions 相同。
type Question struct {
	ExamYear string `json:"exam_year"`
	Text     string `json:"question_text"`
	OptA     string `json:"opt_a"`
	OptB     string `json:"opt_b"`
	OptC     string `json:"opt_c"`
	OptD     string `json:"opt_d"`
	Answer   string `json:"answer"`
	ExpA     string `json:"exp_a_text"`
	ExpB     string `json:"exp_b_text"`
	ExpC     string `json:"exp_c_text"`
	ExpD     string `json:"exp_d_text"`
}

var trailingComma = regexp.MustCompile(`,(\s*[}\]])`)

// parseQuiz 從回答中找出題目的 JSON 陣列；優先使用程式碼區塊。
func parseQuiz(code []string, text string) ([]Question, error) {
	var lastErr error
	for _, source := range append(append([]string{}, code...), text) {
		start, end := strings.Index(source, "["), strings.LastIndex(source, "]")
		if start < 0 || end < start {
			continue
		}
		var rows []map[string]any
		raw := source[start : end+1]
		if err := json.Unmarshal([]byte(raw), &rows); err != nil {
			if err = json.Unmarshal([]byte(trailingComma.ReplaceAllString(raw, "$1")), &rows); err != nil {
				lastErr = err
				continue
			}
		}
		return readQuestions(rows)
	}
	if lastErr != nil {
		return nil, errors.New("測驗題的 JSON 格式不正確")
	}
	return nil, errors.New("回答中找不到測驗題的 JSON")
}

func readQuestions(rows []map[string]any) ([]Question, error) {
	if len(rows) == 0 {
		return nil, errors.New("回答中沒有測驗題")
	}
	questions := make([]Question, 0, len(rows))
	for index, row := range rows {
		value := func(names ...string) string {
			for _, name := range names {
				if item, ok := row[name]; ok && item != nil {
					return strings.TrimSpace(fmt.Sprint(item))
				}
			}
			return ""
		}
		question := Question{
			ExamYear: value("exam_year", "年份"),
			Text:     value("question_text", "題目"),
			OptA:     value("opt_a", "選項A"), OptB: value("opt_b", "選項B"), OptC: value("opt_c", "選項C"), OptD: value("opt_d", "選項D"),
			Answer: strings.ToUpper(strings.Trim(value("answer", "正確答案"), "()（）.． ")),
			ExpA:   value("exp_a_text", "詳解A文字"), ExpB: value("exp_b_text", "詳解B文字"), ExpC: value("exp_c_text", "詳解C文字"), ExpD: value("exp_d_text", "詳解D文字"),
		}
		options := map[string]string{"A": question.OptA, "B": question.OptB, "C": question.OptC, "D": question.OptD}
		if question.Text == "" || question.OptA == "" || question.OptB == "" {
			return nil, fmt.Errorf("第 %d 題缺少題目或選項", index+1)
		}
		if options[question.Answer] == "" {
			return nil, fmt.Errorf("第 %d 題的答案「%s」不是有效選項", index+1, question.Answer)
		}
		questions = append(questions, question)
	}
	return questions, nil
}
