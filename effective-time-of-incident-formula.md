```formula
IF(
  {TimeOfIncident},
  {TimeOfIncident},
  IF(
    {DaysAgo},
    DATEADD({EntryTime}, -({DaysAgo} * 24), 'hours'),
    IF(
      {Ago} = "Last Night",
      DATEADD(
        DATETIME_PARSE(
          DATETIME_FORMAT(
            SET_TIMEZONE(DATEADD({EntryTime}, -1, 'days'), 'America/New_York'),
            'YYYY-MM-DD'
          ) & ' 21:00',
          'YYYY-MM-DD HH:mm'
        ),
        DATETIME_DIFF(
          DATETIME_PARSE(
            DATETIME_FORMAT(
              SET_TIMEZONE(
                DATETIME_PARSE(
                  DATETIME_FORMAT(
                    SET_TIMEZONE(DATEADD({EntryTime}, -1, 'days'), 'America/New_York'),
                    'YYYY-MM-DD'
                  ) & ' 12:00',
                  'YYYY-MM-DD HH:mm'
                ),
                'GMT'
              ),
              'YYYY-MM-DD HH:mm'
            ),
            'YYYY-MM-DD HH:mm'
          ),
          DATETIME_PARSE(
            DATETIME_FORMAT(
              SET_TIMEZONE(
                DATETIME_PARSE(
                  DATETIME_FORMAT(
                    SET_TIMEZONE(DATEADD({EntryTime}, -1, 'days'), 'America/New_York'),
                    'YYYY-MM-DD'
                  ) & ' 12:00',
                  'YYYY-MM-DD HH:mm'
                ),
                'America/New_York'
              ),
              'YYYY-MM-DD HH:mm'
            ),
            'YYYY-MM-DD HH:mm'
          ),
          'hours'
        ),
        'hours'
      ),
      IF(
        {Ago} = "Yesterday",
        DATEADD({EntryTime}, -24, 'hours'),
        IF(
          {Ago} = "Night Before Last",
          DATEADD(
            DATETIME_PARSE(
              DATETIME_FORMAT(
                SET_TIMEZONE(DATEADD({EntryTime}, -2, 'days'), 'America/New_York'),
                'YYYY-MM-DD'
              ) & ' 21:00',
              'YYYY-MM-DD HH:mm'
            ),
            DATETIME_DIFF(
              DATETIME_PARSE(
                DATETIME_FORMAT(
                  SET_TIMEZONE(
                    DATETIME_PARSE(
                      DATETIME_FORMAT(
                        SET_TIMEZONE(DATEADD({EntryTime}, -2, 'days'), 'America/New_York'),
                        'YYYY-MM-DD'
                      ) & ' 12:00',
                      'YYYY-MM-DD HH:mm'
                    ),
                    'GMT'
                  ),
                  'YYYY-MM-DD HH:mm'
                ),
                'YYYY-MM-DD HH:mm'
              ),
              DATETIME_PARSE(
                DATETIME_FORMAT(
                  SET_TIMEZONE(
                    DATETIME_PARSE(
                      DATETIME_FORMAT(
                        SET_TIMEZONE(DATEADD({EntryTime}, -2, 'days'), 'America/New_York'),
                        'YYYY-MM-DD'
                      ) & ' 12:00',
                      'YYYY-MM-DD HH:mm'
                    ),
                    'America/New_York'
                  ),
                  'YYYY-MM-DD HH:mm'
                ),
                'YYYY-MM-DD HH:mm'
              ),
              'hours'
            ),
            'hours'
          ),
          {EntryTime}
        )
      )
    )
  )
)
```
